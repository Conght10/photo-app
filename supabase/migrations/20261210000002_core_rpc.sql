-- Shotbook — RPC lõi. Nguồn: docs/04-api.md, docs/12-business-flows.md (BR-xx), docs/13-authorization.md.
-- Quy ước: RPC trả jsonb { ok: true, ... } hoặc { ok: false, error: '<CODE>' } (mã ở packages/shared/src/errors.ts).

create function public.rpc_error(p_code text) returns jsonb
language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object('ok', false, 'error', p_code)
$$;

create function public.is_occupying(p_status text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select p_status in ('awaiting_deposit', 'pending_confirmation', 'confirmed')
$$;

-- ============================================================ system
-- BF-05: hết hạn giữ chỗ (pg_cron mỗi phút) — có thể giới hạn theo một thợ.
create function public.system_expire_holds(p_owner uuid default null) returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  n integer;
begin
  with expired as (
    update public.bookings b
       set status = 'expired'
     where b.status = 'awaiting_deposit'
       and b.source = 'public'
       and b.hold_expires_at <= now()
       and (p_owner is null or b.owner_id = p_owner)
    returning b.id, b.owner_id
  )
  insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
  select id, owner_id, 'system', 'expired', 'awaiting_deposit', 'expired' from expired;
  get diagnostics n = row_count;
  return n;
end $$;

-- ============================================================ public (service_role only)
create function public.public_get_profile(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare
  p public.profiles%rowtype;
  v_new_slug text;
begin
  select * into p from public.profiles where slug = p_slug and status = 'active';
  if not found then
    -- BF-12: slug cũ còn trong 90 ngày → chuyển hướng
    select pr.slug into v_new_slug
      from public.slug_history h join public.profiles pr on pr.id = h.owner_id
     where h.old_slug = p_slug and h.released_at > now() - interval '90 days' and pr.status = 'active';
    if v_new_slug is not null then
      return jsonb_build_object('ok', true, 'redirectTo', v_new_slug);
    end if;
    return public.rpc_error('NOT_FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'profile', jsonb_build_object(
      'slug', p.slug, 'displayName', p.display_name, 'bio', p.bio, 'avatarUrl', p.avatar_url,
      'timezone', p.timezone, 'cancelPolicy', p.cancel_policy,
      'acceptsDeposit', p.bank_account_no is not null),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', k.id, 'name', k.name, 'description', k.description, 'priceVnd', k.price_vnd,
               'durationMin', k.duration_min, 'depositPercent', k.deposit_percent,
               'depositVnd', public.compute_deposit_vnd(k.price_vnd, k.deposit_percent))
             order by k.sort_order, k.created_at)
        from public.packages k where k.owner_id = p.id and k.active), '[]'::jsonb));
end $$;

-- Dữ liệu thô để server tính slot bằng packages/shared/src/slots.ts (BR-02, BR-07).
create function public.public_get_busy(p_slug text, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare
  p public.profiles%rowtype;
begin
  if p_to <= p_from or p_to - p_from > interval '32 days' then
    return public.rpc_error('VALIDATION');
  end if;
  select * into p from public.profiles where slug = p_slug and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'timeZone', p.timezone, 'bufferMin', p.buffer_min, 'minNoticeHours', p.min_notice_hours,
    'rules', coalesce((select jsonb_agg(jsonb_build_object(
        'weekday', r.weekday, 'startTime', to_char(r.start_time, 'HH24:MI'), 'endTime', to_char(r.end_time, 'HH24:MI')))
      from public.availability_rules r where r.owner_id = p.id), '[]'::jsonb),
    'timeOff', coalesce((select jsonb_agg(jsonb_build_object('startsAt', t.starts_at, 'endsAt', t.ends_at))
      from public.time_off t
     where t.owner_id = p.id and t.ends_at > p_from and t.starts_at < p_to), '[]'::jsonb),
    -- chỉ trả khoảng thời gian bận, không trả thông tin khách
    'busy', coalesce((select jsonb_agg(jsonb_build_object('startsAt', b.starts_at, 'endsAt', b.ends_at))
      from public.bookings b
     where b.owner_id = p.id and b.deleted_at is null and public.is_occupying(b.status)
       and not (b.status = 'awaiting_deposit' and b.source = 'public' and b.hold_expires_at <= now())
       and b.ends_at > p_from - interval '1 hour' and b.starts_at < p_to + interval '1 hour'), '[]'::jsonb));
end $$;

-- BF-02. Một transaction; khoá hồ sơ thợ để tuần tự hoá các lượt đặt công khai của cùng thợ.
create function public.public_create_booking(
  p_slug text, p_package_id uuid, p_starts_at timestamptz, p_client jsonb,
  p_location text, p_note text, p_privacy_version text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_owner public.profiles%rowtype;
  v_pkg public.packages%rowtype;
  v_phone text := p_client ->> 'phone';
  v_name text := btrim(p_client ->> 'name');
  v_ends timestamptz;
  v_local_start timestamp;
  v_local_end timestamp;
  v_buffer interval;
  v_total bigint;
  v_deposit bigint;
  v_status text;
  v_hold timestamptz;
  v_pending integer;
  v_client_id uuid;
  v_booking public.bookings%rowtype;
begin
  select * into v_owner from public.profiles where slug = p_slug and status = 'active' for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into v_pkg from public.packages where id = p_package_id and owner_id = v_owner.id and active;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  if v_phone is null or v_phone !~ '^\+[1-9][0-9]{7,14}$'
     or v_name is null or v_name = '' or char_length(v_name) > 80
     or p_privacy_version is null or p_starts_at is null then
    return public.rpc_error('VALIDATION');
  end if;

  -- BR-04 & giới hạn 180 ngày
  if p_starts_at < now() + make_interval(hours => v_owner.min_notice_hours) then
    return public.rpc_error('TOO_SOON');
  end if;
  if p_starts_at > now() + interval '180 days' then
    return public.rpc_error('TOO_FAR');
  end if;

  v_ends := p_starts_at + make_interval(mins => v_pkg.duration_min);
  v_buffer := make_interval(mins => v_owner.buffer_min);
  v_local_start := p_starts_at at time zone v_owner.timezone;
  v_local_end := v_ends at time zone v_owner.timezone;

  -- BR-02: nằm trọn trong một khung giờ rảnh của cùng ngày địa phương
  if v_local_end::date <> v_local_start::date or not exists (
       select 1 from public.availability_rules r
        where r.owner_id = v_owner.id
          and r.weekday = extract(dow from v_local_start)
          and r.start_time <= v_local_start::time
          and r.end_time >= v_local_end::time) then
    return public.rpc_error('SLOT_TAKEN');
  end if;
  if exists (select 1 from public.time_off t
              where t.owner_id = v_owner.id and t.starts_at < v_ends and t.ends_at > p_starts_at) then
    return public.rpc_error('SLOT_TAKEN');
  end if;

  -- BR-07: hold quá hạn của thợ này không được chặn giờ dù cron chưa chạy
  perform public.system_expire_holds(v_owner.id);

  -- Đệm hai phía (exclusion constraint chỉ bắt chồng giờ thật)
  if exists (select 1 from public.bookings b
              where b.owner_id = v_owner.id and b.deleted_at is null and public.is_occupying(b.status)
                and tstzrange(b.starts_at - v_buffer, b.ends_at + v_buffer, '[)')
                    && tstzrange(p_starts_at, v_ends, '[)')) then
    return public.rpc_error('SLOT_TAKEN');
  end if;

  -- BR-05: 1 lịch chờ cọc còn hạn / SĐT / thợ
  if exists (select 1 from public.bookings b
              where b.owner_id = v_owner.id and b.client_phone = v_phone
                and b.status = 'awaiting_deposit' and b.source = 'public') then
    return public.rpc_error('HOLD_LIMIT');
  end if;

  -- BR-06: tối đa N lịch chờ cọc công khai đồng thời / thợ (+ cảnh báo, không bị rollback)
  select count(*) into v_pending from public.bookings b
   where b.owner_id = v_owner.id and b.status = 'awaiting_deposit' and b.source = 'public';
  if v_pending >= v_owner.max_pending_holds then
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (v_owner.id, 'hold_limit',
            'hold_limit:' || v_owner.id || ':' || to_char(now() at time zone v_owner.timezone, 'YYYY-MM-DD'),
            jsonb_build_object('pending', v_pending))
    on conflict (dedupe_key) do nothing;
    return public.rpc_error('HOLD_LIMIT');
  end if;

  -- BR-01: tiền luôn tính ở server
  v_total := v_pkg.price_vnd;
  v_deposit := public.compute_deposit_vnd(v_total, v_pkg.deposit_percent);
  v_status := case when v_deposit > 0 then 'awaiting_deposit' else 'pending_confirmation' end;
  v_hold := case when v_deposit > 0 then now() + make_interval(hours => v_owner.hold_hours) end;

  begin
    -- BR-10: không ghi đè hồ sơ khách đã có
    insert into public.clients (owner_id, name, phone, zalo, email)
    values (v_owner.id, v_name, v_phone,
            nullif(btrim(p_client ->> 'zalo'), ''), nullif(btrim(p_client ->> 'email'), ''))
    on conflict (owner_id, phone) do nothing
    returning id into v_client_id;
    if v_client_id is null then
      select id into v_client_id from public.clients where owner_id = v_owner.id and phone = v_phone;
    end if;

    insert into public.bookings (
      owner_id, client_id, client_name, client_phone, package_id, package_name, total_vnd, deposit_vnd,
      starts_at, ends_at, location, note, status, source, hold_expires_at, privacy_ack_at, privacy_version)
    values (
      v_owner.id, v_client_id, v_name, v_phone, v_pkg.id, v_pkg.name, v_total, v_deposit,
      p_starts_at, v_ends, nullif(btrim(p_location), ''), nullif(btrim(p_note), ''), v_status, 'public',
      v_hold, now(), p_privacy_version)
    returning * into v_booking;

    insert into public.booking_events (booking_id, owner_id, actor, event, to_status)
    values (v_booking.id, v_owner.id, 'client', 'created', v_status);

    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (v_owner.id, 'booking_created', 'booking_created:' || v_booking.id,
            jsonb_build_object('bookingId', v_booking.id, 'startsAt', v_booking.starts_at,
                               'depositVnd', v_deposit, 'status', v_status));
  exception
    when exclusion_violation then
      return public.rpc_error('SLOT_TAKEN');
    when check_violation or string_data_right_truncation then
      return public.rpc_error('VALIDATION');
  end;

  return jsonb_build_object('ok', true, 'publicToken', v_booking.public_token, 'status', v_status);
end $$;

-- Xem booking theo token (BR-14). Hold quá hạn hiển thị là expired dù cron chưa chạy.
create function public.public_get_booking(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare
  b public.bookings%rowtype;
  p public.profiles%rowtype;
  v_status text;
  v_summary_only boolean;
begin
  select * into b from public.bookings where public_token = p_token and deleted_at is null;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into p from public.profiles where id = b.owner_id and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  v_status := case
    when b.status = 'awaiting_deposit' and b.source = 'public' and b.hold_expires_at <= now() then 'expired'
    else b.status end;
  v_summary_only := now() > b.ends_at + interval '30 days';

  if v_summary_only then
    return jsonb_build_object('ok', true, 'booking', jsonb_build_object(
      'status', v_status, 'packageName', b.package_name, 'startsAt', b.starts_at,
      'photographer', jsonb_build_object('displayName', p.display_name)));
  end if;

  return jsonb_build_object('ok', true, 'booking', jsonb_build_object(
    'status', v_status,
    'holdExpiresAt', b.hold_expires_at,
    'clientClaimedPaid', b.client_claimed_paid_at is not null,
    'packageName', b.package_name,
    'startsAt', b.starts_at, 'endsAt', b.ends_at, 'location', b.location,
    'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd, 'depositCode', b.deposit_code,
    'photographer', jsonb_build_object(
      'displayName', p.display_name, 'phone', p.phone, 'cancelPolicy', p.cancel_policy),
    'payment', case
      when v_status = 'awaiting_deposit' and b.deposit_vnd > 0 and p.bank_account_no is not null then
        jsonb_build_object('bankBin', p.bank_bin, 'accountNo', p.bank_account_no, 'accountName', p.bank_account_name)
      end));
end $$;

-- BF-03 / BR-08: khách báo đã chuyển — idempotent, không đổi status.
create function public.public_claim_paid(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  b public.bookings%rowtype;
begin
  select * into b from public.bookings where public_token = p_token and deleted_at is null for update;
  if not found or not exists (select 1 from public.profiles where id = b.owner_id and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if b.status <> 'awaiting_deposit' or (b.source = 'public' and b.hold_expires_at <= now()) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if b.client_claimed_paid_at is not null then
    return jsonb_build_object('ok', true, 'holdExpiresAt', b.hold_expires_at);
  end if;

  update public.bookings
     set client_claimed_paid_at = now(),
         hold_expires_at = case when hold_expires_at is not null and not hold_extended
                                then hold_expires_at + interval '24 hours' else hold_expires_at end,
         hold_extended = hold_extended or hold_expires_at is not null
   where id = b.id
  returning * into b;

  insert into public.booking_events (booking_id, owner_id, actor, event, data)
  values (b.id, b.owner_id, 'client', 'claimed_paid', jsonb_build_object('holdExpiresAt', b.hold_expires_at));
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  values (b.owner_id, 'claimed_paid', 'claimed_paid:' || b.id,
          jsonb_build_object('bookingId', b.id, 'depositVnd', b.deposit_vnd, 'depositCode', b.deposit_code))
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'holdExpiresAt', b.hold_expires_at);
end $$;

-- ============================================================ owner (authenticated)
create function public.owner_complete_onboarding(p_slug text, p_display_name text, p_terms_version text)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  if exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
     or exists (select 1 from public.reserved_slugs where slug = p_slug)
     or exists (select 1 from public.slug_history where old_slug = p_slug
                 and released_at > now() - interval '90 days') then
    return public.rpc_error('SLUG_UNAVAILABLE');
  end if;
  begin
    insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at)
    values (v_uid, p_slug, btrim(p_display_name), p_terms_version, now());
  exception
    when unique_violation then return public.rpc_error('SLUG_UNAVAILABLE');
    when check_violation or not_null_violation then return public.rpc_error('VALIDATION');
  end;
  return jsonb_build_object('ok', true);
end $$;

-- BF-11 / BR-12: đổi tài khoản nhận cọc cần xác thực ≤ 10 phút (claim amr trong JWT Supabase).
create function public.owner_update_bank(p_bin text, p_account_no text, p_account_name text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
  v_last_auth bigint;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;

  select max((e ->> 'timestamp')::bigint) into v_last_auth
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) e;
  if v_last_auth is null or to_timestamp(v_last_auth) < now() - interval '10 minutes' then
    return public.rpc_error('REAUTH_REQUIRED');
  end if;

  begin
    update public.profiles
       set bank_bin = p_bin, bank_account_no = p_account_no, bank_account_name = p_account_name,
           bank_updated_at = now()
     where id = v_uid;
  exception when check_violation then
    return public.rpc_error('VALIDATION');
  end;

  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'bank_changed',
          jsonb_build_object('bankBin', p_bin, 'accountLast4', right(p_account_no, 4)));
  insert into public.notifications_outbox (user_id, kind, payload)
  values (v_uid, 'bank_changed', jsonb_build_object('accountLast4', right(p_account_no, 4)));
  return jsonb_build_object('ok', true);
end $$;

-- Chuyển trạng thái (bảng ở docs/03-data-model.md; khớp packages/shared/src/booking-status.ts).
create function public.owner_set_booking_status(
  p_booking_id uuid, p_to text, p_amount_vnd bigint default null,
  p_refund_vnd bigint default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
  b public.bookings%rowtype;
  v_from text;
  v_paid bigint;
begin
  select * into b from public.bookings
   where id = p_booking_id and owner_id = v_uid and deleted_at is null
   for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_from := b.status;

  if not (v_from, p_to) in (
      ('awaiting_deposit', 'confirmed'), ('awaiting_deposit', 'cancelled'),
      ('pending_confirmation', 'confirmed'), ('pending_confirmation', 'cancelled'),
      ('confirmed', 'completed'), ('confirmed', 'cancelled'), ('confirmed', 'no_show')) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_to = 'no_show' and now() < b.starts_at then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if (p_amount_vnd is not null and p_amount_vnd < 0) or (p_refund_vnd is not null and p_refund_vnd < 0)
     or char_length(p_note) > 300 then
    return public.rpc_error('VALIDATION');
  end if;

  select coalesce(sum(case when kind = 'refund' then -amount_vnd else amount_vnd end), 0)
    into v_paid from public.payments where booking_id = b.id;

  if v_from = 'awaiting_deposit' and p_to = 'confirmed' then
    -- BR-15: ghi số tiền thực nhận
    if coalesce(p_amount_vnd, b.deposit_vnd) <= 0 then
      return public.rpc_error('VALIDATION');
    end if;
    insert into public.payments (booking_id, owner_id, kind, amount_vnd, note)
    values (b.id, b.owner_id, 'deposit', coalesce(p_amount_vnd, b.deposit_vnd), p_note);
  elsif p_to = 'completed' and coalesce(p_amount_vnd, 0) > 0 then
    insert into public.payments (booking_id, owner_id, kind, amount_vnd, note)
    values (b.id, b.owner_id, 'balance', p_amount_vnd, p_note);
  elsif v_from = 'confirmed' and p_to = 'cancelled' then
    -- BF-08: đã có tiền thì phải nói rõ hoàn bao nhiêu (0 = không hoàn)
    if v_paid > 0 and p_refund_vnd is null then
      return public.rpc_error('VALIDATION');
    end if;
    if coalesce(p_refund_vnd, 0) > v_paid then
      return public.rpc_error('VALIDATION');
    end if;
    if coalesce(p_refund_vnd, 0) > 0 then
      insert into public.payments (booking_id, owner_id, kind, amount_vnd, note)
      values (b.id, b.owner_id, 'refund', p_refund_vnd, p_note);
    end if;
  end if;

  update public.bookings
     set status = p_to,
         hold_expires_at = case when p_to = 'awaiting_deposit' then hold_expires_at end,
         cancel_reason = case when p_to = 'cancelled' then p_note else cancel_reason end
   where id = b.id;

  insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status, data)
  values (b.id, b.owner_id, 'owner', p_to, v_from, p_to,
          jsonb_strip_nulls(jsonb_build_object('amountVnd', p_amount_vnd, 'refundVnd', p_refund_vnd)));

  return jsonb_build_object('ok', true, 'status', p_to);
end $$;

-- ============================================================ grants
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.public_get_profile(text),
  public.public_get_busy(text, timestamptz, timestamptz),
  public.public_create_booking(text, uuid, timestamptz, jsonb, text, text, text),
  public.public_get_booking(text),
  public.public_claim_paid(text),
  public.system_expire_holds(uuid)
to service_role;

grant execute on function
  public.owner_complete_onboarding(text, text, text),
  public.owner_update_bank(text, text, text),
  public.owner_set_booking_status(uuid, text, bigint, bigint, text)
to authenticated;
