-- Bước L `package_manual_approval` (docs/28 §2.5, §5.2, §9.2 L; BR-80..BR-82, BR-14, BR-16; P28-71..75).
-- Thay (create or replace, cùng chữ ký) internal_create_booking, owner_set_booking_status, public_get_busy, public_get_booking,
-- public_get_profile. Không sửa migration cũ; đoạn "chưa có cài đặt duyệt tay" ở 20261219000013 được thay ở đây.
-- NOTE(P6): customer_list_bookings/customer_get_booking vẫn hiển thị `pending_confirmation` cho lịch quá hạn duyệt tới khi
-- cron (mỗi phút) hoặc lượt đặt mới hết hạn nó; chỉ phép đọc giờ bận/đặt mới coi là trống ngay (BR-81).
-- NOTE(P6): owner_create_manual_booking/owner_reschedule_booking không tự hết hạn lịch chờ duyệt quá hạn; chờ cron (<= 1 phút).

alter table public.packages add column requires_approval boolean not null default false;
comment on column public.packages.requires_approval is
  'BR-80: duyệt tay trước khi khách chuyển cọc; chỉ có nghĩa khi cọc > 0';

create or replace function public.internal_create_booking(
  p_slug text, p_package_id uuid, p_starts_at timestamptz, p_client jsonb,
  p_location text, p_note text, p_privacy_version text, p_source text, p_customer_id uuid,
  p_client_request_id uuid default null, p_entry text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  v_approval timestamptz;
  v_pending integer;
  v_client_id uuid;
  v_booking public.bookings%rowtype;
  v_hold_id uuid;
  v_hold_mine boolean;
  v_ids uuid[];
  v_level text;
  v_manual boolean;
  v_app boolean := p_source = 'app';
begin
  if p_source not in ('public', 'app') or (v_app and p_customer_id is null) then
    return public.rpc_error('VALIDATION');
  end if;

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

  -- Thợ chặn khách (theo customer_id hoặc băm SĐT; áp cả web): NOT_FOUND (X11, BR-65)
  if exists (select 1 from public.blocked_customers bc
              where bc.owner_id = v_owner.id
                and (bc.phone_hash = public.internal_phone_hash(v_phone)
                     or (p_customer_id is not null and bc.customer_id = p_customer_id))) then
    return public.rpc_error('NOT_FOUND');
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

  -- BR-07: hold / chờ duyệt quá hạn của thợ này không được chặn giờ dù cron chưa chạy
  perform public.system_expire_holds(v_owner.id);

  -- Đệm hai phía (exclusion constraint chỉ bắt chồng giờ thật)
  if exists (select 1 from public.bookings b
              where b.owner_id = v_owner.id and b.deleted_at is null and public.is_occupying(b.status)
                and tstzrange(b.starts_at - v_buffer, b.ends_at + v_buffer, '[)')
                    && tstzrange(p_starts_at, v_ends, '[)')) then
    return public.rpc_error('SLOT_TAKEN');
  end if;

  -- BR-05: 1 lịch chờ cọc còn hạn / thợ, khớp theo SĐT (web + app) hoặc theo tài khoản (app; D7a)
  select b.id, b.customer_id is not distinct from p_customer_id into v_hold_id, v_hold_mine
    from public.bookings b
   where b.owner_id = v_owner.id and public.is_public_source(b.source)
     and (b.status = 'awaiting_deposit'
          or (b.status = 'pending_confirmation' and b.approval_expires_at > now()))  -- BR-82
     and (b.client_phone = v_phone or (p_customer_id is not null and b.customer_id = p_customer_id))
   limit 1;
  if found then
    if not v_app then
      return public.rpc_error('HOLD_LIMIT');
    end if;
    return public.rpc_error('HOLD_LIMIT') || jsonb_strip_nulls(jsonb_build_object(
      'scope', 'per_owner', 'existingBookingId', case when v_hold_mine then v_hold_id end));
  end if;

  -- Bậc tin cậy (chỉ đường app; web không gọi — BR-79) và giới hạn giữ chỗ theo tài khoản (D7b, D21)
  if v_app then
    v_level := public.customer_trust_level(p_customer_id, v_owner.id) ->> 'level';
    if v_level in ('new', 'restricted') then
      -- awaiting_deposit còn hạn + pending_confirmation còn hạn chờ duyệt, toàn app
      select array_agg(b.id) into v_ids from public.bookings b
       where b.customer_id = p_customer_id and b.deleted_at is null
         and ((b.status = 'awaiting_deposit' and b.hold_expires_at > now())
              or (b.status = 'pending_confirmation'
                  and (b.approval_expires_at is null or b.approval_expires_at > now())));
      if coalesce(cardinality(v_ids), 0) >= public.internal_trust_param('TRUST_HOLD_LIMIT_NEW') then
        return public.rpc_error('HOLD_LIMIT') || jsonb_strip_nulls(jsonb_build_object(
          'scope', case when v_level = 'restricted' then 'restricted' else 'per_account' end,
          'existingBookingId', case when cardinality(v_ids) = 1 then v_ids[1] end));
      end if;
    else
      select array_agg(b.id) into v_ids from public.bookings b
       where b.customer_id = p_customer_id and b.status = 'awaiting_deposit'
         and b.deleted_at is null and b.hold_expires_at > now();
      if coalesce(cardinality(v_ids), 0) >= public.internal_trust_param('HOLD_LIMIT_PER_ACCOUNT') then
        return public.rpc_error('HOLD_LIMIT') || jsonb_build_object('scope', 'per_account');
      end if;
    end if;
  end if;

  -- BR-06: tối đa N lịch chờ cọc (web + app) đồng thời / thợ (+ cảnh báo, không bị rollback)
  select count(*) into v_pending from public.bookings b
   where b.owner_id = v_owner.id and public.is_public_source(b.source)
     and (b.status = 'awaiting_deposit'
          or (b.status = 'pending_confirmation' and b.approval_expires_at > now()));  -- BR-82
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
  if v_app and v_level in ('new', 'restricted') then
    -- Luôn "Chờ thợ duyệt" bất kể cọc của gói; không có hạn giữ cho tới khi thợ duyệt; hết hạn chờ duyệt 48 giờ.
    v_status := 'pending_confirmation';
    v_hold := null;
    v_approval := now() + make_interval(hours => public.internal_trust_param('APPROVAL_TTL_HOURS'));
  end if;
  -- BR-80 (bước L): gói duyệt tay (cờ + cọc > 0) cho CẢ web lẫn app. Ngoại lệ: lịch app của khách `trusted` khi thợ bật
  -- allow_trusted_direct đi thẳng awaiting_deposit (BR-76). Gói cọc 0% bỏ qua cờ (BR-16). Bậc new/restricted đã xử lý ở trên.
  v_manual := v_pkg.requires_approval and v_deposit > 0;
  if v_manual and not (v_app and v_level in ('new', 'restricted'))
     and not (v_app and v_level = 'trusted' and v_owner.allow_trusted_direct) then
    v_status := 'pending_confirmation';
    v_hold := null;
    v_approval := now() + make_interval(hours => public.internal_trust_param('APPROVAL_TTL_HOURS'));
  end if;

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
      starts_at, ends_at, location, note, status, source, hold_expires_at, privacy_ack_at, privacy_version,
      customer_id, client_request_id, source_detail, trust_level_at_booking, approval_expires_at)
    values (
      v_owner.id, v_client_id, v_name, v_phone, v_pkg.id, v_pkg.name, v_total, v_deposit,
      p_starts_at, v_ends, nullif(btrim(p_location), ''), nullif(btrim(p_note), ''), v_status, p_source,
      v_hold, now(), p_privacy_version, p_customer_id, p_client_request_id, p_entry, v_level, v_approval)
    returning * into v_booking;

    insert into public.booking_events (booking_id, owner_id, actor, event, to_status, data)
    values (v_booking.id, v_owner.id, 'client', 'created', v_status,
            case when v_app then jsonb_build_object('via', 'app') else '{}'::jsonb end);

    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (v_owner.id, 'booking_created', 'booking_created:' || v_booking.id,
            jsonb_build_object('bookingId', v_booking.id, 'startsAt', v_booking.starts_at,
                               'depositVnd', v_deposit, 'status', v_status)
              || case when v_app then jsonb_build_object('source', 'app') else '{}'::jsonb end);

    if v_app then
      perform public.internal_enqueue_customer_notification(p_customer_id, 'booking_held',
        'booking_held:' || v_booking.id,
        jsonb_strip_nulls(jsonb_build_object(
          'bookingId', v_booking.id, 'startsAt', v_booking.starts_at, 'status', v_status,
          'holdExpiresAt', v_hold, 'photographerName', v_owner.display_name)));
    end if;
  exception
    when exclusion_violation then
      return public.rpc_error('SLOT_TAKEN');
    when unique_violation then
      select * into v_booking from public.bookings
       where customer_id = p_customer_id and client_request_id = p_client_request_id;
      if not found then
        raise;
      end if;
      v_status := v_booking.status;
      v_hold := v_booking.hold_expires_at;
    when check_violation or string_data_right_truncation then
      return public.rpc_error('VALIDATION');
  end;

  return jsonb_build_object('ok', true, 'bookingId', v_booking.id, 'publicToken', v_booking.public_token,
                            'status', v_status, 'holdExpiresAt', v_hold);
end $$;

create or replace function public.owner_set_booking_status(
  p_booking_id uuid, p_to text, p_amount_vnd bigint default null,
  p_refund_vnd bigint default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  b public.bookings%rowtype;
  v_from text;
  v_paid bigint;
  v_hold timestamptz;
  v_hours smallint;
begin
  select * into b from public.bookings
   where id = p_booking_id and owner_id = v_uid and deleted_at is null
   for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_from := b.status;

  -- BR-07: hold (web/app) đã quá hạn thì coi như hết hạn ngay (không chờ pg_cron), giống trang của khách.
  if v_from = 'awaiting_deposit' and public.is_public_source(b.source) and b.hold_expires_at <= now() then
    update public.bookings set status = 'expired' where id = b.id;
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
    values (b.id, b.owner_id, 'system', 'expired', 'awaiting_deposit', 'expired');
    if b.customer_id is not null then
      perform public.internal_enqueue_customer_notification(b.customer_id, 'hold_expired',
        'hold_expired:' || b.id, jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at));
    end if;
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  -- §5.2: quá hạn chờ duyệt (48 giờ) thì hết hạn ngay, giờ được mở lại
  if v_from = 'pending_confirmation' and b.approval_expires_at <= now() then
    update public.bookings set status = 'expired', approval_expires_at = null where id = b.id;
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
    values (b.id, b.owner_id, 'system', 'approval_expired', 'pending_confirmation', 'expired');
    if b.customer_id is not null then
      perform public.internal_enqueue_customer_notification(b.customer_id, 'hold_expired',
        'hold_expired:' || b.id, jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at, 'reason', 'approval'));
    end if;
    return public.rpc_error('INVALID_TRANSITION');
  end if;

  if not (v_from, p_to) in (
      ('awaiting_deposit', 'confirmed'), ('awaiting_deposit', 'cancelled'),
      ('pending_confirmation', 'confirmed'), ('pending_confirmation', 'cancelled'),
      ('pending_confirmation', 'awaiting_deposit'),
      ('confirmed', 'completed'), ('confirmed', 'cancelled'), ('confirmed', 'no_show')) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  -- Chỉ lịch đang chờ duyệt có cọc > 0 (ép theo bậc D21 hoặc gói duyệt tay BR-80; cả web lẫn app) mới chuyển sang chờ cọc.
  if p_to = 'awaiting_deposit'
     and (b.deposit_vnd <= 0
          or not (b.approval_expires_at is not null
                  or coalesce(b.trust_level_at_booking, '') in ('new', 'restricted'))) then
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

  if p_to = 'awaiting_deposit' then
    -- BR-07/BR-09 áp từ lúc duyệt
    select hold_hours into v_hours from public.profiles where id = b.owner_id;
    v_hold := now() + make_interval(hours => v_hours);
  end if;

  update public.bookings
     set status = p_to,
         hold_expires_at = case when p_to = 'awaiting_deposit' then v_hold end,
         approval_expires_at = null,
         cancel_reason = case when p_to = 'cancelled' then p_note else cancel_reason end,
         confirmed_at = case when p_to = 'confirmed' then coalesce(confirmed_at, now()) else confirmed_at end,
         completed_at = case when p_to = 'completed' then now() else completed_at end
   where id = b.id;

  insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status, data)
  values (b.id, b.owner_id, 'owner', p_to, v_from, p_to,
          jsonb_strip_nulls(jsonb_build_object('amountVnd', p_amount_vnd, 'refundVnd', p_refund_vnd)));

  if b.customer_id is not null and p_to = 'confirmed' then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'deposit_confirmed',
      'deposit_confirmed:' || b.id, jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at));
  elsif b.customer_id is not null and p_to = 'cancelled' then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'booking_cancelled',
      'booking_cancelled:' || b.id, jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at));
  elsif b.customer_id is not null and p_to = 'awaiting_deposit' then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'booking_approved_pay',
      'booking_approved_pay:' || b.id,
      jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at, 'holdExpiresAt', v_hold));
  end if;

  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'status', p_to, 'holdExpiresAt', v_hold));
end $$;

create or replace function public.public_get_busy(p_slug text, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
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
       and not (b.status = 'awaiting_deposit' and public.is_public_source(b.source) and b.hold_expires_at <= now())
       and not (b.status = 'pending_confirmation' and b.approval_expires_at <= now())  -- BR-81
       and b.ends_at > p_from - interval '1 hour' and b.starts_at < p_to + interval '1 hour'), '[]'::jsonb));
end $$;

create or replace function public.public_get_booking(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
  p public.profiles%rowtype;
  v_status text;
  v_summary_only boolean;
  v_res jsonb;
begin
  select * into b from public.bookings where public_token = p_token and deleted_at is null;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into p from public.profiles where id = b.owner_id and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  v_status := public.internal_effective_status(b.status, b.source, b.hold_expires_at);
  v_summary_only := now() > b.ends_at + interval '30 days';

  if v_summary_only then
    return jsonb_build_object('ok', true, 'booking', jsonb_build_object(
      'status', v_status, 'packageName', b.package_name, 'startsAt', b.starts_at,
      'photographer', jsonb_build_object('displayName', p.display_name)));
  end if;

  v_res := jsonb_build_object('ok', true, 'booking', jsonb_build_object(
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
  -- BR-14/BR-80: lịch đang chờ duyệt (có hạn duyệt) chưa có mã chuyển cọc.
  if b.status = 'pending_confirmation' and b.approval_expires_at is not null then
    v_res := jsonb_set(v_res, '{booking}', (v_res -> 'booking') - 'depositCode');
  end if;
  return v_res;
end $$;

create or replace function public.public_get_profile(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  pp public.photographer_public%rowtype;
  v_new_slug text;
  v_cover jsonb;
  v_avatar jsonb;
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

  select * into pp from public.photographer_public where owner_id = p.id;
  select public.internal_public_media_json(m) into v_cover from public.portfolio_media m
   where m.id = pp.cover_media_id and m.owner_id = p.id and m.kind = 'sample' and m.status = 'approved'
     and not m.hidden_by_owner and not m.hidden_by_operator;
  select public.internal_public_media_json(m) into v_avatar from public.portfolio_media m
   where m.id = pp.avatar_media_id and m.owner_id = p.id and m.kind = 'avatar' and m.status = 'approved'
     and not m.hidden_by_owner and not m.hidden_by_operator;

  return jsonb_build_object(
    'ok', true,
    'profile', jsonb_build_object(
      'slug', p.slug, 'displayName', p.display_name, 'bio', p.bio, 'avatarUrl', p.avatar_url,
      'timezone', p.timezone, 'cancelPolicy', p.cancel_policy,
      'acceptsDeposit', p.bank_account_no is not null)
    -- thêm (bước C): khoá mới, bỏ khoá null
    || jsonb_strip_nulls(jsonb_build_object(
      'tagline', pp.tagline, 'yearsExperience', pp.years_experience,
      'verified', pp.verified_at is not null,
      'cover', v_cover, 'avatar', v_avatar,
      'styles', (select coalesce(jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name) order by t.sort_order), '[]'::jsonb)
                   from public.style_tags t where t.slug = any (pp.style_slugs) and t.active),
      'regions', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'slug', g.slug, 'name', g.name, 'isPrimary', r.is_primary)
                                            order by r.is_primary desc, g.sort_order), '[]'::jsonb)
                    from public.photographer_regions r join public.regions g on g.id = r.region_id
                   where r.owner_id = p.id and g.active),
      'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name) order by c.sort_order), '[]'::jsonb)
                       from public.photographer_categories pc join public.shoot_categories c on c.id = pc.category_id
                      where pc.owner_id = p.id and c.active),
      'rating', jsonb_strip_nulls(jsonb_build_object('count', pp.rating_count,
                  'avg', case when pp.rating_count >= 3 then round(pp.rating_sum::numeric / pp.rating_count, 1) end)),
      'sampleCount', (select count(*) from public.portfolio_media m
                       where m.owner_id = p.id and m.kind = 'sample' and m.status = 'approved'
                         and not m.hidden_by_owner and not m.hidden_by_operator))),
    'portfolio', coalesce((
      select jsonb_agg(public.internal_public_media_json(x) order by x.sort_order, x.created_at, x.id)
        from (select * from public.portfolio_media m
               where m.owner_id = p.id and m.kind = 'sample' and m.status = 'approved'
                 and not m.hidden_by_owner and not m.hidden_by_operator
               order by m.sort_order, m.created_at, m.id limit 12) x), '[]'::jsonb),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', k.id, 'name', k.name, 'description', k.description, 'priceVnd', k.price_vnd,
               'durationMin', k.duration_min, 'depositPercent', k.deposit_percent,
               'depositVnd', public.compute_deposit_vnd(k.price_vnd, k.deposit_percent),
               'requiresApproval', k.requires_approval and public.compute_deposit_vnd(k.price_vnd, k.deposit_percent) > 0,
               'includes', jsonb_strip_nulls(jsonb_build_object(
                 'photoCount', k.photo_count, 'locationCount', k.location_count,
                 'deliveryDays', k.delivery_days, 'categoryId', k.category_id,
                 'extras', case when cardinality(k.extras) > 0 then to_jsonb(k.extras) end)))
             order by k.sort_order, k.created_at)
        from public.packages k where k.owner_id = p.id and k.active), '[]'::jsonb));
end $$;

