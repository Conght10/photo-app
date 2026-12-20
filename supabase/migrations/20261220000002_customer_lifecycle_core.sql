-- Bước J `customer_lifecycle` — phần 1/2 (docs/28 §5.3, §8, §8.1, §8.2; BR-33, BR-34, D19; P28-39, P28-50):
-- helper xoá/ẩn danh dữ liệu khách + RPC phía khách (preview, yêu cầu xoá, xuất dữ liệu của mình).

-- bookings_customer_source_chk (E) bắt buộc customer_id cho source = 'app' nên `on delete set null` hay ẩn danh sau khi xoá
-- sẽ vi phạm. Nới: customer_id có thể null khi hàng đã ẩn danh (anonymized_at) — D19.
alter table public.bookings drop constraint bookings_customer_source_chk;
alter table public.bookings add constraint bookings_customer_source_chk
  check (source <> 'app' or customer_id is not null or anonymized_at is not null);

-- ============================================================ internal_delete_customer
-- Dùng chung cho customer_request_account_deletion, admin_delete_customer, owner_request_account_deletion (vai trò kép).
-- Hiệu lực ngay (§8.1 bước 2). Không kiểm xác thực lại / ACTIVE_BOOKINGS: các hàm gọi tự kiểm.
create function public.internal_delete_customer(
  p_uid uuid, p_keep_reviews boolean, p_actor text, p_actor_id uuid, p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b record;
  v_cancelled integer := 0;
begin
  update public.customer_profiles set status = 'deleted', deleted_at = now() where id = p_uid and status <> 'deleted';

  -- Huỷ lịch chưa cọc (kể cả khách đã báo chuyển — thợ tự đối soát); giải phóng giờ.
  for b in
    select id, owner_id, starts_at, status, client_claimed_paid_at from public.bookings
     where customer_id = p_uid and deleted_at is null and status in ('awaiting_deposit', 'pending_confirmation')
     for update
  loop
    update public.bookings
       set status = 'cancelled', cancel_reason = 'account_deleted', approval_expires_at = null
     where id = b.id;
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status, data)
    values (b.id, b.owner_id, 'client', 'cancelled', b.status, 'cancelled', jsonb_build_object('reason', 'account_deleted'));
    -- Thợ nhận tin kiểu hệ thống, không tên khách (không PII trong push).
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (b.owner_id, 'booking_cancelled', 'booking_cancelled:' || b.id || ':acct',
            jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at, 'reason', 'customer_account_deleted',
                               'claimedPaid', b.client_claimed_paid_at is not null))
    on conflict (dedupe_key) do nothing;
    v_cancelled := v_cancelled + 1;
  end loop;

  delete from public.device_tokens where user_id = p_uid;
  delete from public.saved_photographers where customer_id = p_uid;

  -- Đánh giá: giữ nội dung ẩn danh ngay (an toàn hơn chờ 30 ngày) hoặc xoá hẳn (+ review_edits cascade, điểm thợ tính lại bằng trigger).
  if p_keep_reviews then
    update public.reviews set customer_id = null, author_display = 'Khách đã xoá tài khoản' where customer_id = p_uid;
  else
    delete from public.reviews where customer_id = p_uid;
  end if;

  -- Chỉ thu hồi phiên khi người này không còn hồ sơ thợ sống (§8.2: xoá phần khách giữ nguyên đăng nhập thợ).
  if not exists (select 1 from public.profiles where id = p_uid and status <> 'deleted') then
    delete from auth.sessions where user_id = p_uid;
  end if;

  insert into public.audit_log (actor, actor_id, subject_user_id, action, reason, data)
  values (p_actor, p_actor_id, p_uid, 'customer_deletion_requested', p_reason,
          jsonb_build_object('keepReviews', p_keep_reviews, 'cancelledBookings', v_cancelled));
end $$;
revoke all on function public.internal_delete_customer(uuid, boolean, text, uuid, text)
  from public, anon, authenticated, service_role;

-- ============================================================ internal_anonymize_customer_data (§8 bảng)
-- Idempotent. Giữ số liệu tiền, bỏ PII; booking.customer_id = null (hợp lệ nhờ anonymized_at).
create function public.internal_anonymize_customer_data(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  if p_ids is null or cardinality(p_ids) = 0 then
    return 0;
  end if;

  -- clients chỉ sinh từ lịch app của khách này (không còn lịch nào khác) → ẩn danh; còn lịch khác thì giữ (dữ liệu của thợ).
  update public.clients c
     set name = 'Khách đã xoá tài khoản',
         phone = '+840' || lpad(((('x' || substr(md5(c.id::text), 1, 12))::bit(48)::bigint) % 100000000)::text, 8, '0') || '0',
         zalo = null, email = null, note = null
   where exists (select 1 from public.bookings b where b.client_id = c.id and b.source = 'app' and b.customer_id = any (p_ids))
     and not exists (select 1 from public.bookings b where b.client_id = c.id
                       and (b.source <> 'app' or b.customer_id is null or b.customer_id <> all (p_ids)));

  update public.bookings
     set client_name = 'Khách đã xoá tài khoản', client_phone = '+840000000000', location = null, note = null,
         cancel_reason = null, anonymized_at = coalesce(anonymized_at, now()), customer_id = null
   where customer_id = any (p_ids);
  get diagnostics n = row_count;

  update public.reviews set customer_id = null, author_display = 'Khách đã xoá tài khoản' where customer_id = any (p_ids);

  update public.customer_profiles
     set display_name = 'Khách đã xoá tài khoản', phone = null, device_hash = null
   where id = any (p_ids) and status = 'deleted';
  return n;
end $$;
revoke all on function public.internal_anonymize_customer_data(uuid[]) from public, anon, authenticated, service_role;

-- ============================================================ customer_get_deletion_preview (§5.3)
create function public.customer_get_deletion_preview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_aw integer;
  v_pe integer;
  v_cf integer;
begin
  if v_uid is null or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous)
     or not exists (select 1 from public.customer_profiles where id = v_uid and status in ('active', 'suspended')) then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select count(*) filter (where status = 'awaiting_deposit' and (hold_expires_at is null or hold_expires_at > now())),
         count(*) filter (where status = 'pending_confirmation' and (approval_expires_at is null or approval_expires_at > now())),
         count(*) filter (where status = 'confirmed' and ends_at > now())
    into v_aw, v_pe, v_cf
    from public.bookings where customer_id = v_uid and deleted_at is null;
  return jsonb_build_object(
    'ok', true,
    'upcoming', jsonb_build_object('awaitingDeposit', v_aw, 'pendingConfirmation', v_pe, 'confirmed', v_cf),
    'reviewCount', (select count(*) from public.reviews where customer_id = v_uid),
    'savedCount', (select count(*) from public.saved_photographers where customer_id = v_uid),
    'blockedByActiveBookings', v_cf > 0,
    'isOwner', exists (select 1 from public.profiles where id = v_uid and status <> 'deleted'));
end $$;

-- ============================================================ customer_request_account_deletion (§5.3, §8.1; BR-12, A4)
create function public.customer_request_account_deletion(p_keep_reviews boolean default true) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous) then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if p_keep_reviews is null then
    return public.rpc_error('VALIDATION');
  end if;
  perform 1 from public.customer_profiles where id = v_uid and status in ('active', 'suspended') for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if not public.recently_authenticated(10) then
    return public.rpc_error('REAUTH_REQUIRED');
  end if;
  -- A4: lịch đã xác nhận chưa diễn ra → khách liên hệ thợ để huỷ trước
  if exists (select 1 from public.bookings
              where customer_id = v_uid and deleted_at is null and status = 'confirmed' and ends_at > now()) then
    return public.rpc_error('ACTIVE_BOOKINGS');
  end if;
  perform public.internal_delete_customer(v_uid, p_keep_reviews, 'customer', v_uid, null);
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ customer_export_my_data (§5.3, mức S/X16; BR-34)
create function public.customer_export_my_data() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  c public.customer_profiles%rowtype;
  v_limit integer := 1000;
  v_bookings jsonb;
  v_reviews jsonb;
  v_saved jsonb;
  v_data jsonb;
  v_total integer;
  v_truncated boolean := false;
begin
  if v_uid is null or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous) then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into c from public.customer_profiles where id = v_uid and status in ('active', 'suspended');
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if not public.recently_authenticated(10) then
    return public.rpc_error('REAUTH_REQUIRED');
  end if;
  if not public.system_rate_limit('cexport:' || v_uid::text, 1, 86400) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 86400);
  end if;

  select count(*) into v_total from public.bookings where customer_id = v_uid and deleted_at is null;
  loop
    -- Chỉ dữ liệu của chính khách: không SĐT/ngân hàng/Zalo của thợ, không public_token, không ghi chú nội bộ của thợ.
    select coalesce(jsonb_agg(x.j order by x.starts_at desc), '[]'::jsonb) into v_bookings
      from (select b.starts_at, jsonb_strip_nulls(jsonb_build_object(
              'id', b.id, 'status', b.status, 'packageName', b.package_name,
              'startsAt', b.starts_at, 'endsAt', b.ends_at, 'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd,
              'location', b.location, 'note', b.note, 'cancelReason', b.cancel_reason,
              'createdAt', b.created_at, 'confirmedAt', b.confirmed_at, 'completedAt', b.completed_at,
              'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name))) as j
              from public.bookings b join public.profiles p on p.id = b.owner_id
             where b.customer_id = v_uid and b.deleted_at is null
             order by b.starts_at desc limit v_limit) x;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', r.id, 'rating', r.rating, 'body', r.body, 'status', r.status, 'createdAt', r.created_at,
             'ownerReply', r.owner_reply,
             'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name))) order by r.created_at desc), '[]'::jsonb)
      into v_reviews
      from (select * from public.reviews where customer_id = v_uid order by created_at desc limit v_limit) r
      join public.profiles p on p.id = r.owner_id;
    select coalesce(jsonb_agg(jsonb_build_object('createdAt', s.created_at,
             'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name)) order by s.created_at desc), '[]'::jsonb)
      into v_saved
      from (select * from public.saved_photographers where customer_id = v_uid order by created_at desc limit v_limit) s
      join public.profiles p on p.id = s.owner_id;
    v_data := jsonb_build_object(
      'profile', jsonb_strip_nulls(jsonb_build_object(
        'displayName', c.display_name, 'phone', c.phone, 'termsVersion', c.terms_version,
        'acceptedTermsAt', c.accepted_terms_at, 'createdAt', c.created_at,
        'notifyShootReminders', c.notify_shoot_reminders, 'notifyReviewPrompts', c.notify_review_prompts)),
      'bookings', v_bookings, 'reviews', v_reviews, 'saved', v_saved);
    exit when octet_length(v_data::text) <= 1048576 or v_limit <= 10;
    v_limit := v_limit / 2;   -- vượt trần 1 MiB: giảm số dòng, phần còn lại qua hỗ trợ (admin_export_customer_data)
  end loop;
  v_truncated := v_total > v_limit
                 or (select count(*) from public.reviews where customer_id = v_uid) > v_limit
                 or (select count(*) from public.saved_photographers where customer_id = v_uid) > v_limit;

  insert into public.audit_log (actor, actor_id, subject_user_id, action)
  values ('customer', v_uid, v_uid, 'dsr_export');
  return jsonb_build_object('ok', true, 'exportedAt', now(), 'data', v_data, 'truncated', v_truncated);
end $$;

-- ============================================================ grants
revoke all on function
  public.customer_get_deletion_preview(), public.customer_request_account_deletion(boolean), public.customer_export_my_data()
  from public, anon, authenticated, service_role;
grant execute on function
  public.customer_get_deletion_preview(), public.customer_request_account_deletion(boolean), public.customer_export_my_data()
  to authenticated;
