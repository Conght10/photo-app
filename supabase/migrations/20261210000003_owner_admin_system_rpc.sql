-- Shotbook — RPC còn lại cho thợ, vận hành và job hệ thống.
-- Nguồn: docs/04-api.md §3–4, docs/12-business-flows.md (BF-06..BF-15), docs/15-data-governance.md §4.

-- subscriptions phải sống sót khi xoá tài khoản (chứng từ kế toán) → bỏ liên kết thay vì chặn xoá.
alter table public.subscriptions alter column owner_id drop not null;
alter table public.subscriptions drop constraint subscriptions_owner_id_fkey;
alter table public.subscriptions add constraint subscriptions_owner_id_fkey
  foreign key (owner_id) references public.profiles(id) on delete set null;

-- ============================================================ helpers
-- BR-12: lần xác thực gần nhất (claim amr của JWT Supabase) trong p_minutes phút.
create function public.recently_authenticated(p_minutes integer default 10) returns boolean
language sql stable set search_path = pg_catalog, public as $$
  select coalesce(
    (select to_timestamp(max((e ->> 'timestamp')::bigint)) >= now() - make_interval(mins => p_minutes)
       from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) e),
    false)
$$;

-- ============================================================ owner
-- BF-12: đổi slug — 30 ngày/lần, slug cũ giữ & chuyển hướng 90 ngày.
create function public.owner_change_slug(p_slug text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = v_uid for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p.slug = p_slug then
    return jsonb_build_object('ok', true);
  end if;
  if p.slug_changed_at is not null and p.slug_changed_at > now() - interval '30 days' then
    return public.rpc_error('SLUG_COOLDOWN');
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
     or exists (select 1 from public.reserved_slugs where slug = p_slug)
     or exists (select 1 from public.slug_history where old_slug = p_slug and owner_id <> v_uid
                  and released_at > now() - interval '90 days') then
    return public.rpc_error('SLUG_UNAVAILABLE');
  end if;

  begin
    update public.profiles set slug = p_slug, slug_changed_at = now() where id = v_uid;
  exception when unique_violation then
    return public.rpc_error('SLUG_UNAVAILABLE');
  end;
  delete from public.slug_history where old_slug = p_slug;  -- lấy lại slug cũ của chính mình
  insert into public.slug_history (old_slug, owner_id) values (p.slug, v_uid)
  on conflict (old_slug) do update set owner_id = excluded.owner_id, released_at = now();
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'slug_changed', jsonb_build_object('from', p.slug, 'to', p_slug));
  return jsonb_build_object('ok', true);
end $$;

-- BF-07: dời lịch (giữ nguyên thời lượng).
create function public.owner_reschedule_booking(p_booking_id uuid, p_new_starts_at timestamptz) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  b public.bookings%rowtype;
  v_new_ends timestamptz;
begin
  select * into b from public.bookings
   where id = p_booking_id and owner_id = auth.uid() and deleted_at is null for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if not public.is_occupying(b.status) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_new_starts_at is null or p_new_starts_at > now() + interval '180 days' then
    return public.rpc_error('VALIDATION');
  end if;
  v_new_ends := p_new_starts_at + (b.ends_at - b.starts_at);

  begin
    update public.bookings set starts_at = p_new_starts_at, ends_at = v_new_ends where id = b.id;
  exception when exclusion_violation then
    return public.rpc_error('SLOT_TAKEN');
  end;
  insert into public.booking_events (booking_id, owner_id, actor, event, data)
  values (b.id, b.owner_id, 'owner', 'rescheduled',
          jsonb_build_object('from', b.starts_at, 'to', p_new_starts_at));
  return jsonb_build_object('ok', true);
end $$;

-- BF-06: booking thủ công. p_client_id hoặc p_client {name, phone, zalo?, email?};
-- p_package_id hoặc p_custom {name, priceVnd, durationMin, depositVnd?}; p_paid_deposit_vnd > 0 → đã cọc.
create function public.owner_create_manual_booking(
  p_client_id uuid, p_client jsonb, p_package_id uuid, p_custom jsonb,
  p_starts_at timestamptz, p_paid_deposit_vnd bigint default 0,
  p_location text default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
  v_client public.clients%rowtype;
  v_pkg public.packages%rowtype;
  v_name text;
  v_total bigint;
  v_deposit bigint;
  v_duration integer;
  v_status text;
  b public.bookings%rowtype;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_starts_at is null or coalesce(p_paid_deposit_vnd, 0) < 0 then
    return public.rpc_error('VALIDATION');
  end if;

  if p_package_id is not null then
    select * into v_pkg from public.packages where id = p_package_id and owner_id = v_uid;
    if not found then
      return public.rpc_error('NOT_FOUND');
    end if;
    v_name := v_pkg.name;
    v_total := v_pkg.price_vnd;
    v_duration := v_pkg.duration_min;
    v_deposit := public.compute_deposit_vnd(v_total, v_pkg.deposit_percent);
  else
    v_name := btrim(p_custom ->> 'name');
    v_total := (p_custom ->> 'priceVnd')::bigint;
    v_duration := (p_custom ->> 'durationMin')::integer;
    v_deposit := coalesce((p_custom ->> 'depositVnd')::bigint, 0);
    if v_name is null or v_name = '' or v_total is null or v_total < 0
       or v_duration is null or v_duration not between 15 and 960 or v_deposit < 0 then
      return public.rpc_error('VALIDATION');
    end if;
  end if;
  if coalesce(p_paid_deposit_vnd, 0) > 0 then
    v_deposit := p_paid_deposit_vnd;
  end if;
  if v_deposit > v_total then
    return public.rpc_error('VALIDATION');
  end if;
  v_status := case when coalesce(p_paid_deposit_vnd, 0) > 0 or v_deposit = 0 then 'confirmed'
                   else 'awaiting_deposit' end;

  begin
    if p_client_id is not null then
      select * into v_client from public.clients where id = p_client_id and owner_id = v_uid;
      if not found then
        return public.rpc_error('NOT_FOUND');
      end if;
    else
      insert into public.clients (owner_id, name, phone, zalo, email)
      values (v_uid, btrim(p_client ->> 'name'), p_client ->> 'phone',
              nullif(btrim(p_client ->> 'zalo'), ''), nullif(btrim(p_client ->> 'email'), ''))
      on conflict (owner_id, phone) do nothing;
      select * into v_client from public.clients where owner_id = v_uid and phone = p_client ->> 'phone';
      if not found then
        return public.rpc_error('VALIDATION');
      end if;
    end if;

    insert into public.bookings (
      owner_id, client_id, client_name, client_phone, package_id, package_name, total_vnd, deposit_vnd,
      starts_at, ends_at, location, note, status, source)
    values (
      v_uid, v_client.id, v_client.name, v_client.phone, v_pkg.id, v_name, v_total, v_deposit,
      p_starts_at, p_starts_at + make_interval(mins => v_duration),
      nullif(btrim(p_location), ''), nullif(btrim(p_note), ''), v_status, 'manual')
    returning * into b;

    if coalesce(p_paid_deposit_vnd, 0) > 0 then
      insert into public.payments (booking_id, owner_id, kind, amount_vnd)
      values (b.id, v_uid, 'deposit', p_paid_deposit_vnd);
    end if;
    insert into public.booking_events (booking_id, owner_id, actor, event, to_status)
    values (b.id, v_uid, 'owner', 'created', v_status);
  exception
    when exclusion_violation then return public.rpc_error('SLOT_TAKEN');
    when check_violation or not_null_violation or invalid_text_representation then
      return public.rpc_error('VALIDATION');
  end;

  return jsonb_build_object('ok', true, 'bookingId', b.id, 'publicToken', b.public_token, 'status', v_status);
end $$;

create function public.owner_record_balance(p_booking_id uuid, p_amount_vnd bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  b public.bookings%rowtype;
begin
  select * into b from public.bookings
   where id = p_booking_id and owner_id = auth.uid() and deleted_at is null for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if b.status not in ('confirmed', 'completed') then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_amount_vnd is null or p_amount_vnd <= 0 then
    return public.rpc_error('VALIDATION');
  end if;
  insert into public.payments (booking_id, owner_id, kind, amount_vnd) values (b.id, b.owner_id, 'balance', p_amount_vnd);
  insert into public.booking_events (booking_id, owner_id, actor, event, data)
  values (b.id, b.owner_id, 'owner', 'balance_recorded', jsonb_build_object('amountVnd', p_amount_vnd));
  return jsonb_build_object('ok', true);
end $$;

-- Thu hồi link thanh toán bị lộ (docs/13 §5).
create function public.owner_rotate_booking_token(p_booking_id uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_token text;
  v_owner uuid;
begin
  update public.bookings set public_token = public.gen_public_token()
   where id = p_booking_id and owner_id = auth.uid() and deleted_at is null
  returning public_token, owner_id into v_token, v_owner;
  if v_token is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.booking_events (booking_id, owner_id, actor, event)
  values (p_booking_id, v_owner, 'owner', 'token_rotated');
  return jsonb_build_object('ok', true, 'publicToken', v_token);
end $$;

-- Chống chiếm giữ lịch (T1): huỷ các lịch chờ cọc công khai chưa được báo chuyển, tạo từ p_since.
create function public.owner_cancel_pending_bulk(p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  with cancelled as (
    update public.bookings
       set status = 'cancelled', cancel_reason = 'bulk_cancel_pending'
     where owner_id = auth.uid() and status = 'awaiting_deposit' and source = 'public'
       and client_claimed_paid_at is null and created_at >= p_since and deleted_at is null
    returning id, owner_id
  )
  insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
  select id, owner_id, 'owner', 'cancelled', 'awaiting_deposit', 'cancelled' from cancelled;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'cancelled', n);
end $$;

create function public.owner_register_device(p_token text, p_platform text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_token is null or p_token !~ '^ExponentPushToken\[[A-Za-z0-9_-]{10,100}\]$'
     or p_platform not in ('ios', 'android') then
    return public.rpc_error('VALIDATION');
  end if;
  -- token chuyển sang tài khoản hiện tại nếu thiết bị đổi người dùng
  insert into public.device_tokens (user_id, expo_token, platform) values (v_uid, p_token, p_platform)
  on conflict (expo_token) do update
     set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- BF-13: xoá tài khoản — cần xác thực lại; ẩn ngay, xoá cứng sau 30 ngày (system_hard_delete).
create function public.owner_request_account_deletion() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and status <> 'deleted') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if not public.recently_authenticated(10) then
    return public.rpc_error('REAUTH_REQUIRED');
  end if;
  update public.profiles set status = 'deleted', deleted_at = now() where id = v_uid;
  delete from public.device_tokens where user_id = v_uid;
  delete from auth.sessions where user_id = v_uid;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action)
  values ('owner', v_uid, v_uid, 'account_deletion_requested');
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ public
-- BF-15: báo cáo vi phạm.
create function public.public_report_profile(p_slug text, p_reason text, p_detail text, p_contact text)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  begin
    insert into public.abuse_reports (target_owner_id, target_slug, reason, detail, reporter_contact)
    values ((select id from public.profiles where slug = p_slug), p_slug, p_reason,
            nullif(btrim(p_detail), ''), nullif(btrim(p_contact), ''));
  exception when check_violation or not_null_violation then
    return public.rpc_error('VALIDATION');
  end;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ operator (service_role, bắt buộc lý do, có audit)
create function public.admin_require_reason(p_reason text) returns void
language plpgsql immutable set search_path = pg_catalog as $$
begin
  if p_reason is null or char_length(btrim(p_reason)) < 5 then
    raise exception 'REASON_REQUIRED' using errcode = '22023';
  end if;
end $$;

create function public.admin_suspend_profile(p_owner uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.admin_require_reason(p_reason);
  update public.profiles set status = 'suspended', status_reason = p_reason
   where id = p_owner and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, subject_owner_id, action, reason) values ('operator', p_owner, 'suspended', p_reason);
  insert into public.notifications_outbox (user_id, kind, payload)
  values (p_owner, 'profile_suspended', '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_unsuspend_profile(p_owner uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.admin_require_reason(p_reason);
  update public.profiles set status = 'active', status_reason = null where id = p_owner and status = 'suspended';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, subject_owner_id, action, reason) values ('operator', p_owner, 'unsuspended', p_reason);
  return jsonb_build_object('ok', true);
end $$;

-- BF-14: ghi nhận thanh toán gói Pro (đối soát thủ công).
create function public.admin_set_plan(p_owner uuid, p_until date, p_amount_vnd bigint, p_reference text, p_reason text)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  p public.profiles%rowtype;
  v_start date;
begin
  perform public.admin_require_reason(p_reason);
  select * into p from public.profiles where id = p_owner and status <> 'deleted' for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_start := greatest(current_date, coalesce((p.plan_until at time zone p.timezone)::date, current_date));
  if p_until is null or p_until <= v_start or p_amount_vnd is null or p_amount_vnd <= 0 then
    return public.rpc_error('VALIDATION');
  end if;
  insert into public.subscriptions (owner_id, plan, period_start, period_end, amount_vnd, paid_at, reference)
  values (p_owner, 'pro', v_start, p_until, p_amount_vnd, now(), p_reference);
  update public.profiles
     set plan = 'pro', plan_until = (p_until::timestamp + interval '1 day') at time zone p.timezone
   where id = p_owner;
  insert into public.audit_log (actor, subject_owner_id, action, reason, data)
  values ('operator', p_owner, 'plan_set', p_reason,
          jsonb_build_object('until', p_until, 'amountVnd', p_amount_vnd, 'reference', p_reference));
  insert into public.notifications_outbox (user_id, kind, payload)
  values (p_owner, 'plan_changed', jsonb_build_object('plan', 'pro', 'until', p_until));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_close_report(p_report_id uuid, p_status text, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_target uuid;
begin
  perform public.admin_require_reason(p_reason);
  if p_status not in ('actioned', 'dismissed') then
    return public.rpc_error('VALIDATION');
  end if;
  update public.abuse_reports set status = p_status, closed_at = now()
   where id = p_report_id and status = 'open'
  returning target_owner_id into v_target;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, subject_owner_id, action, reason, data)
  values ('operator', v_target, 'report_closed', p_reason, jsonb_build_object('reportId', p_report_id, 'status', p_status));
  return jsonb_build_object('ok', true);
end $$;

-- Yêu cầu của chủ thể dữ liệu (docs/15 §5).
create function public.admin_export_owner_data(p_owner uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_result jsonb;
begin
  perform public.admin_require_reason(p_reason);
  select jsonb_build_object(
    'profile', to_jsonb(p) - 'id',
    'packages', coalesce((select jsonb_agg(to_jsonb(k)) from public.packages k where k.owner_id = p.id), '[]'),
    'availability', coalesce((select jsonb_agg(to_jsonb(a)) from public.availability_rules a where a.owner_id = p.id), '[]'),
    'clients', coalesce((select jsonb_agg(to_jsonb(c)) from public.clients c where c.owner_id = p.id), '[]'),
    'bookings', coalesce((select jsonb_agg(to_jsonb(b) - 'public_token') from public.bookings b where b.owner_id = p.id), '[]'),
    'payments', coalesce((select jsonb_agg(to_jsonb(x)) from public.payments x where x.owner_id = p.id), '[]'),
    'subscriptions', coalesce((select jsonb_agg(to_jsonb(s)) from public.subscriptions s where s.owner_id = p.id), '[]'))
    into v_result
    from public.profiles p where p.id = p_owner;
  if v_result is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, subject_owner_id, action, reason) values ('operator', p_owner, 'data_exported', p_reason);
  return jsonb_build_object('ok', true, 'data', v_result);
end $$;

-- ============================================================ system jobs (pg_cron)
create function public.system_enqueue_hold_expiring() returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  select b.owner_id, 'hold_expiring', 'hold_expiring:' || b.id,
         jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at, 'holdExpiresAt', b.hold_expires_at)
    from public.bookings b
   where b.status = 'awaiting_deposit' and b.source = 'public' and b.deleted_at is null
     and b.hold_expires_at > now() and b.hold_expires_at <= now() + interval '1 hour'
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.system_enqueue_tomorrow_reminders() returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  select p.id, 'tomorrow_reminder',
         'tomorrow_reminder:' || p.id || ':' || ((now() at time zone p.timezone)::date + 1),
         jsonb_build_object('count', count(*))
    from public.profiles p
    join public.bookings b on b.owner_id = p.id
   where p.status = 'active' and b.deleted_at is null
     and b.status in ('confirmed', 'awaiting_deposit', 'pending_confirmation')
     and (b.starts_at at time zone p.timezone)::date = (now() at time zone p.timezone)::date + 1
   group by p.id, p.timezone
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- BR-16: nhắc thợ duyệt booking chờ > 72h (mỗi ngày một lần).
create function public.system_enqueue_pending_reminders() returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  select b.owner_id, 'pending_reminder', 'pending_reminder:' || b.id || ':' || current_date,
         jsonb_build_object('bookingId', b.id)
    from public.bookings b
   where b.status = 'pending_confirmation' and b.deleted_at is null
     and b.created_at <= now() - interval '72 hours'
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.system_downgrade_plans() returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  with downgraded as (
    update public.profiles set plan = 'free'
     where plan = 'pro' and plan_until is not null and plan_until + interval '7 days' < now()
    returning id
  )
  insert into public.notifications_outbox (user_id, kind, payload)
  select id, 'plan_changed', jsonb_build_object('plan', 'free') from downgraded;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.system_purge() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_rate integer;
  v_outbox integer;
  v_slugs integer;
begin
  delete from public.rate_limits where window_start < now() - interval '24 hours';
  get diagnostics v_rate = row_count;
  delete from public.notifications_outbox where created_at < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  delete from public.slug_history where released_at < now() - interval '90 days';
  get diagnostics v_slugs = row_count;
  return jsonb_build_object('rateLimits', v_rate, 'outbox', v_outbox, 'slugHistory', v_slugs);
end $$;

-- docs/15 §4: ẩn danh booking không có tiền đã expired/cancelled > 90 ngày.
create function public.system_anonymize() returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  update public.bookings b
     set client_name = 'Đã ẩn danh', client_phone = '+840000000000', location = null, note = null,
         cancel_reason = null, anonymized_at = now()
   where b.status in ('expired', 'cancelled') and b.anonymized_at is null
     and b.updated_at < now() - interval '90 days'
     and not exists (select 1 from public.payments x where x.booking_id = b.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- BF-13: xoá cứng tài khoản đã yêu cầu xoá > 30 ngày (cascade sang mọi dữ liệu của thợ).
create function public.system_hard_delete() returns integer
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare
  n integer;
  v_ids uuid[];
begin
  select array_agg(id) into v_ids from public.profiles
   where status = 'deleted' and deleted_at < now() - interval '30 days';
  if v_ids is null then
    return 0;
  end if;
  -- cho phép ẩn danh audit_log và cascade xoá booking_events (trigger append-only)
  perform set_config('app.allow_purge', 'on', true);
  update public.audit_log set data = '{}'::jsonb where subject_owner_id = any (v_ids);
  delete from auth.users where id = any (v_ids);
  get diagnostics n = row_count;
  perform set_config('app.allow_purge', 'off', true);
  insert into public.audit_log (actor, action, data)
  values ('system', 'accounts_hard_deleted', jsonb_build_object('count', n));
  return n;
end $$;

-- ============================================================ grants
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.public_get_profile(text),
  public.public_get_busy(text, timestamptz, timestamptz),
  public.public_create_booking(text, uuid, timestamptz, jsonb, text, text, text),
  public.public_get_booking(text),
  public.public_claim_paid(text),
  public.public_report_profile(text, text, text, text),
  public.system_expire_holds(uuid),
  public.system_enqueue_hold_expiring(),
  public.system_enqueue_tomorrow_reminders(),
  public.system_enqueue_pending_reminders(),
  public.system_downgrade_plans(),
  public.system_purge(),
  public.system_anonymize(),
  public.system_hard_delete(),
  public.admin_suspend_profile(uuid, text),
  public.admin_unsuspend_profile(uuid, text),
  public.admin_set_plan(uuid, date, bigint, text, text),
  public.admin_close_report(uuid, text, text),
  public.admin_export_owner_data(uuid, text)
to service_role;

grant execute on function
  public.owner_complete_onboarding(text, text, text),
  public.owner_update_bank(text, text, text),
  public.owner_set_booking_status(uuid, text, bigint, bigint, text),
  public.owner_change_slug(text),
  public.owner_reschedule_booking(uuid, timestamptz),
  public.owner_create_manual_booking(uuid, jsonb, uuid, jsonb, timestamptz, bigint, text, text),
  public.owner_record_balance(uuid, bigint),
  public.owner_rotate_booking_token(uuid),
  public.owner_cancel_pending_bulk(timestamptz),
  public.owner_register_device(text, text),
  public.owner_request_account_deletion()
to authenticated;
