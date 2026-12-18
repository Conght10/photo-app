-- Bước D (phần còn lại) `notify_generalization` (docs/28 §2.15, §7, §9.1). Đã có từ 20261218000003: FK sang auth.users,
-- cột `audience`, system_claim_notifications left join profiles. Migration này thêm:
--   1. mở rộng `kind` (giữ 9 giá trị cũ + các kind ở §7 cho cả thợ và khách);
--   2. OPTED_OUT: system_claim_notifications đánh dấu `sent` + last_error = 'OPTED_OUT' cho tin người nhận đã tắt
--      (qua internal_notification_opted_out — bản này chưa có tuỳ chọn nào nên luôn false; D2 thay thân hàm);
--   3. internal_register_device (lõi dùng chung owner_/customer_register_device);
--   4. audit_log: subject_user_id + actor 'customer';
--   5. is_public_source (hàm điều kiện nguồn booking; áp vào các hàm ở bước E).
alter table public.notifications_outbox drop constraint notifications_outbox_kind_check;
alter table public.notifications_outbox add constraint notifications_outbox_kind_check check (kind in (
  -- thợ (04 §6)
  'booking_created', 'claimed_paid', 'hold_expiring', 'hold_limit', 'tomorrow_reminder',
  'bank_changed', 'pending_reminder', 'plan_changed', 'profile_suspended',
  -- thợ (28 §7.2)
  'review_received', 'media_decision', 'verification_decided', 'discovery_paused', 'discovery_resumed',
  -- khách (28 §7.1); hold_expiring dùng chung
  'booking_held', 'hold_expired', 'deposit_confirmed', 'booking_cancelled', 'booking_approved_pay',
  'booking_rescheduled', 'shoot_reminder', 'review_prompt', 'review_replied', 'account_suspended',
  -- cả hai phía
  'review_hidden', 'moderation_notice', 'appeal_decided', 'report_resolved'));

-- Người nhận đã tắt loại tin này chưa? (D2 thay thân hàm bằng đọc profiles.notify_*.) Hàm nội bộ: không role nào gọi trực tiếp.
create function public.internal_notification_opted_out(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select false
$$;
revoke all on function public.internal_notification_opted_out(uuid, text) from public, anon, authenticated, service_role;

create or replace function public.system_claim_notifications(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rows jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'invalid limit';
  end if;
  -- Tin đến hạn mà người nhận đã tắt: bỏ qua im lặng (không gửi, không đếm lần thử).
  update public.notifications_outbox o
     set status = 'sent', sent_at = now(), last_error = 'OPTED_OUT'
   where o.status = 'pending' and o.next_attempt_at <= now()
     and public.internal_notification_opted_out(o.user_id, o.kind);

  with due as (
    select o.id
      from public.notifications_outbox o
     where o.status = 'pending' and o.next_attempt_at <= now()
     order by o.next_attempt_at, o.id
     limit p_limit
     for update skip locked
  ), leased as (
    update public.notifications_outbox o
       set attempts = o.attempts + 1,
           next_attempt_at = now() + interval '2 minutes'
      from due
     where o.id = due.id
    returning o.id, o.user_id, o.kind, o.payload, o.attempts, o.audience
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id,
           'kind', l.kind,
           'audience', l.audience,
           'payload', l.payload,
           'attempts', l.attempts,
           'timeZone', coalesce(p.timezone, 'Asia/Ho_Chi_Minh'),
           'tokens', coalesce((select jsonb_agg(d.expo_token order by d.last_seen_at desc)
                                 from public.device_tokens d where d.user_id = l.user_id), '[]'::jsonb)
         ) order by l.id), '[]'::jsonb)
    into v_rows
    from leased l
    left join public.profiles p on p.id = l.user_id;
  return v_rows;
end $$;

-- Lõi đăng ký thiết bị: token thuộc về thiết bị, chuyển sang tài khoản hiện tại nếu đổi người dùng. KHÔNG kiểm vai trò
-- (owner_register_device kiểm có profiles; customer_register_device ở bước E kiểm customer_profiles).
create function public.internal_register_device(p_user uuid, p_token text, p_platform text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_token is null or p_token !~ '^ExponentPushToken\[[A-Za-z0-9_-]{10,100}\]$'
     or p_platform is null or p_platform not in ('ios', 'android') then
    return public.rpc_error('VALIDATION');
  end if;
  insert into public.device_tokens (user_id, expo_token, platform) values (p_user, p_token, p_platform)
  on conflict (expo_token) do update
     set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.internal_register_device(uuid, text, text) from public, anon, authenticated, service_role;

-- Giữ nguyên hành vi: chưa có hồ sơ thợ → NOT_FOUND (kiểm trước, rồi mới tới lõi).
create or replace function public.owner_register_device(p_token text, p_platform text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  return public.internal_register_device(v_uid, p_token, p_platform);
end $$;

-- audit_log: chủ thể không phải thợ (khách) + actor 'customer' (tên check mặc định của Postgres: audit_log_actor_check).
alter table public.audit_log add column subject_user_id uuid;
alter table public.audit_log drop constraint audit_log_actor_check;
alter table public.audit_log add constraint audit_log_actor_check
  check (actor in ('owner', 'operator', 'system', 'customer'));
create index audit_subject_user on public.audit_log (subject_user_id, created_at) where subject_user_id is not null;

-- Booking đặt qua người ngoài (có hạn giữ chỗ): `public` (web) và `app` (khách trong app, bước E thêm giá trị 'app').
create function public.is_public_source(p_source text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p_source in ('public', 'app')
$$;
revoke all on function public.is_public_source(text) from public, anon, authenticated, service_role;
