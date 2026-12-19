-- Bước E `customer_accounts` (docs/28 §2.3, §2.4, §2.17, §5.2, §5.3, §5.4, §7.1, §9.2; P28-03..P28-06, P28-11..P28-18, P28-48, P28-53, P28-61).
-- Lõi rủi ro cao nhất: `public_create_booking` giữ nguyên hành vi (P28-13) nhưng chạy qua `internal_create_booking`;
-- `public_claim_paid` chạy qua `internal_claim_paid`. Booking `source = 'app'` có hạn giữ chỗ như `public` qua
-- `is_public_source` (đã có từ bước D). Bậc tin cậy khách (D21) làm ở bước K (migration sau), KHÔNG ở đây.

-- ============================================================ customer_profiles (§2.3)
create table public.customer_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  notify_shoot_reminders boolean not null default true,
  notify_review_prompts boolean not null default true,
  terms_version text not null,
  accepted_terms_at timestamptz not null,
  device_hash text check (char_length(device_hash) <= 128),     -- X12: băm do app gửi, chỉ ghi lần đầu
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  status_reason text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customer_profiles_updated_at before update on public.customer_profiles
  for each row execute function public.set_updated_at();
alter table public.customer_profiles enable row level security;

create policy customer_profiles_select_self on public.customer_profiles for select to authenticated
  using (id = (select auth.uid()));
-- Không policy insert/delete: tạo qua customer_ensure_profile. Khách bị khoá không sửa được hồ sơ.
create policy customer_profiles_update_self on public.customer_profiles for update to authenticated
  using (id = (select auth.uid()) and status = 'active')
  with check (id = (select auth.uid()) and status = 'active');
-- status_reason, device_hash: chỉ vận hành/DEFINER đọc (không grant cột).
grant select (id, display_name, phone, notify_shoot_reminders, notify_review_prompts, terms_version,
              accepted_terms_at, status, deleted_at, created_at, updated_at)
  on public.customer_profiles to authenticated;
grant update (display_name, phone, notify_shoot_reminders, notify_review_prompts)
  on public.customer_profiles to authenticated;

-- ============================================================ băm SĐT (BR-65): pepper nằm trong DB, không trong code
create table public.app_secrets (key text primary key, value text not null);
alter table public.app_secrets enable row level security;           -- không policy, không grant: chỉ DEFINER đọc
insert into public.app_secrets (key, value) values ('phone_pepper', encode(extensions.gen_random_bytes(32), 'hex'));

create function public.internal_phone_hash(p_phone text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(extensions.digest(p_phone || (select value from public.app_secrets where key = 'phone_pepper'),
                                  'sha256'), 'hex')
$$;
revoke all on function public.internal_phone_hash(text) from public, anon, authenticated, service_role;

-- ============================================================ bookings (§2.4)
alter table public.bookings add column customer_id uuid references auth.users(id) on delete set null;
alter table public.bookings drop constraint bookings_source_check;
alter table public.bookings add constraint bookings_source_check check (source in ('public', 'app', 'manual'));
-- Check cũ `source <> 'public' or ack` có tên do Postgres sinh: tra theo định nghĩa.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.bookings'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%privacy_ack_at%' and pg_get_constraintdef(oid) like '%public%'
  loop
    execute format('alter table public.bookings drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.bookings add constraint bookings_privacy_ack_chk
  check (source = 'manual' or (privacy_ack_at is not null and privacy_version is not null));
alter table public.bookings add constraint bookings_customer_source_chk
  check (source <> 'app' or customer_id is not null);
alter table public.bookings
  add column confirmed_at timestamptz,
  add column completed_at timestamptz,
  add column client_request_id uuid,
  add column source_detail text check (source_detail in ('discovery', 'saved', 'deep_link')),
  add column shoot_marked_by_customer_at timestamptz;
create index bookings_customer on public.bookings (customer_id, starts_at desc) where customer_id is not null;
create unique index bookings_client_request on public.bookings (customer_id, client_request_id)
  where client_request_id is not null;

-- Backfill từ booking_events (trước đây không có cột): lần đầu `to_status = 'confirmed'` / lần đầu 'completed'.
update public.bookings b set confirmed_at = e.at
  from (select booking_id, min(created_at) as at from public.booking_events
         where to_status = 'confirmed' group by booking_id) e
 where e.booking_id = b.id and b.confirmed_at is null;
update public.bookings b set completed_at = e.at
  from (select booking_id, max(created_at) as at from public.booking_events
         where to_status = 'completed' group by booking_id) e
 where e.booking_id = b.id and b.completed_at is null;

-- ============================================================ blocked_customers (§2.17)
create table public.blocked_customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid references auth.users(id) on delete cascade,
  phone_hash text,
  created_at timestamptz not null default now(),
  check (customer_id is not null or phone_hash is not null),
  unique (owner_id, customer_id),
  unique (owner_id, phone_hash)
);
create index blocked_customers_customer on public.blocked_customers (customer_id) where customer_id is not null;
create index blocked_customers_phone on public.blocked_customers (phone_hash) where phone_hash is not null;
alter table public.blocked_customers enable row level security;
create policy blocked_customers_owner_select on public.blocked_customers for select to authenticated
  using (owner_id = (select auth.uid()));
-- Thợ không đọc được customer_id/phone_hash thô (BR-65); ghi chỉ qua RPC.
grant select (id, owner_id, created_at) on public.blocked_customers to authenticated;

-- ============================================================ helper nội bộ
-- uid của khách hợp lệ (không ẩn danh, có customer_profiles active) hoặc null.
create function public.internal_require_customer() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null
     or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous)
     or not exists (select 1 from public.customer_profiles where id = v_uid and status = 'active') then
    return null;
  end if;
  return v_uid;
end $$;
revoke all on function public.internal_require_customer() from public, anon, authenticated, service_role;

create function public.internal_enqueue_customer_notification(
  p_user uuid, p_kind text, p_dedupe text, p_payload jsonb
) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
  values (p_user, 'customer', p_kind, p_dedupe, p_payload)
  on conflict (dedupe_key) do nothing
$$;
revoke all on function public.internal_enqueue_customer_notification(uuid, text, text, jsonb)
  from public, anon, authenticated, service_role;

-- Trạng thái hiển thị: hold quá hạn hiển thị `expired` dù cron chưa chạy (BR-07).
create function public.internal_effective_status(p_status text, p_source text, p_hold timestamptz) returns text
language sql stable set search_path = public, pg_temp as $$
  select case when p_status = 'awaiting_deposit' and public.is_public_source(p_source) and p_hold <= now()
              then 'expired' else p_status end
$$;
revoke all on function public.internal_effective_status(text, text, timestamptz)
  from public, anon, authenticated, service_role;

-- Tuỳ chọn thông báo của khách (D2 đã làm phần thợ).
create or replace function public.internal_notification_opted_out(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_kind
    when 'review_received' then exists (select 1 from public.profiles where id = p_user and not notify_new_reviews)
    when 'tomorrow_reminder' then exists (select 1 from public.profiles where id = p_user and not notify_tomorrow)
    when 'shoot_reminder' then exists (select 1 from public.customer_profiles
                                        where id = p_user and not notify_shoot_reminders)
    when 'review_prompt' then exists (select 1 from public.customer_profiles
                                       where id = p_user and not notify_review_prompts)
    when 'review_replied' then exists (select 1 from public.customer_profiles
                                        where id = p_user and not notify_review_prompts)
    else false
  end
$$;

-- ============================================================ system_expire_holds: is_public_source + tin cho khách (§2.4, §7.1)
create or replace function public.system_expire_holds(p_owner uuid default null) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  with expired as (
    update public.bookings b
       set status = 'expired'
     where b.status = 'awaiting_deposit'
       and public.is_public_source(b.source)
       and b.hold_expires_at <= now()
       and (p_owner is null or b.owner_id = p_owner)
    returning b.id, b.owner_id, b.customer_id, b.starts_at
  ), ev as (
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
    select id, owner_id, 'system', 'expired', 'awaiting_deposit', 'expired' from expired
    returning 1
  ), ob as (
    insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
    select customer_id, 'customer', 'hold_expired', 'hold_expired:' || id,
           jsonb_build_object('bookingId', id, 'startsAt', starts_at)
      from expired where customer_id is not null
    on conflict (dedupe_key) do nothing
    returning 1
  )
  select count(*) into n from ev;
  return n;
end $$;

-- ============================================================ public_get_busy / public_get_booking: is_public_source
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
       and b.ends_at > p_from - interval '1 hour' and b.starts_at < p_to + interval '1 hour'), '[]'::jsonb));
end $$;

create or replace function public.public_get_booking(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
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

  v_status := public.internal_effective_status(b.status, b.source, b.hold_expires_at);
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

-- ============================================================ internal_create_booking (§5.2)
-- Một nơi duy nhất giữ: khoá hồ sơ thợ, BR-07, BR-02, BR-04..06, BR-01, BR-10, exclusion, booking_events, outbox.
-- p_source 'public' (customer null) hoặc 'app' (customer = auth.uid()). Trả { ok, bookingId, publicToken, status,
-- holdExpiresAt } hoặc lỗi; wrapper tự chọn trường trả ra (customer_* KHÔNG bao giờ trả publicToken).
create function public.internal_create_booking(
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
  v_pending integer;
  v_client_id uuid;
  v_booking public.bookings%rowtype;
  v_hold_id uuid;
  v_hold_mine boolean;
  v_cnt integer;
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

  -- Thợ chặn khách (theo customer_id hoặc băm SĐT; áp cả web): NOT_FOUND để không lộ việc bị chặn (X11, BR-65).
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

  -- BR-07: hold quá hạn của thợ này không được chặn giờ dù cron chưa chạy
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
   where b.owner_id = v_owner.id and b.status = 'awaiting_deposit' and public.is_public_source(b.source)
     and (b.client_phone = v_phone or (p_customer_id is not null and b.customer_id = p_customer_id))
   limit 1;
  if found then
    if not v_app then
      return public.rpc_error('HOLD_LIMIT');
    end if;
    return public.rpc_error('HOLD_LIMIT') || jsonb_strip_nulls(jsonb_build_object(
      'scope', 'per_owner', 'existingBookingId', case when v_hold_mine then v_hold_id end));
  end if;

  -- D7b: tối đa 3 lịch chờ cọc còn hạn trên toàn hệ thống cho một tài khoản
  if v_app then
    select count(*), min(b.id::text)::uuid into v_cnt, v_hold_id
      from public.bookings b
     where b.customer_id = p_customer_id and b.status = 'awaiting_deposit'
       and b.deleted_at is null and b.hold_expires_at > now();
    if v_cnt >= 3 then
      return public.rpc_error('HOLD_LIMIT') || jsonb_strip_nulls(jsonb_build_object(
        'scope', 'per_account', 'existingBookingId', case when v_cnt = 1 then v_hold_id end));
    end if;
  end if;

  -- BR-06: tối đa N lịch chờ cọc (web + app) đồng thời / thợ (+ cảnh báo, không bị rollback)
  select count(*) into v_pending from public.bookings b
   where b.owner_id = v_owner.id and b.status = 'awaiting_deposit' and public.is_public_source(b.source);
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
      starts_at, ends_at, location, note, status, source, hold_expires_at, privacy_ack_at, privacy_version,
      customer_id, client_request_id, source_detail)
    values (
      v_owner.id, v_client_id, v_name, v_phone, v_pkg.id, v_pkg.name, v_total, v_deposit,
      p_starts_at, v_ends, nullif(btrim(p_location), ''), nullif(btrim(p_note), ''), v_status, p_source,
      v_hold, now(), p_privacy_version, p_customer_id, p_client_request_id, p_entry)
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
      -- gửi lặp (customer_id, client_request_id) chạy song song: trả lại booking đã có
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
revoke all on function public.internal_create_booking(text, uuid, timestamptz, jsonb, text, text, text, text, uuid, uuid, text)
  from public, anon, authenticated, service_role;

-- BF-02 (web): hành vi và dạng trả về giữ nguyên (P28-13).
create or replace function public.public_create_booking(
  p_slug text, p_package_id uuid, p_starts_at timestamptz, p_client jsonb,
  p_location text, p_note text, p_privacy_version text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r jsonb;
begin
  r := public.internal_create_booking(p_slug, p_package_id, p_starts_at, p_client, p_location, p_note,
                                      p_privacy_version, 'public', null);
  if (r ->> 'ok')::boolean is not true then
    return r;
  end if;
  return jsonb_build_object('ok', true, 'publicToken', r ->> 'publicToken', 'status', r ->> 'status');
end $$;

-- ============================================================ internal_claim_paid (§5.2)
-- BF-03 / BR-08: khách báo đã chuyển — idempotent, không đổi status. p_via 'app' ghi vào booking_events.
create function public.internal_claim_paid(p_booking_id uuid, p_via text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  if not found or not exists (select 1 from public.profiles where id = b.owner_id and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if b.status <> 'awaiting_deposit' or (public.is_public_source(b.source) and b.hold_expires_at <= now()) then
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
  values (b.id, b.owner_id, 'client', 'claimed_paid',
          jsonb_build_object('holdExpiresAt', b.hold_expires_at)
            || case when p_via is not null then jsonb_build_object('via', p_via) else '{}'::jsonb end);
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  values (b.owner_id, 'claimed_paid', 'claimed_paid:' || b.id,
          jsonb_build_object('bookingId', b.id, 'depositVnd', b.deposit_vnd, 'depositCode', b.deposit_code))
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'holdExpiresAt', b.hold_expires_at);
end $$;
revoke all on function public.internal_claim_paid(uuid, text) from public, anon, authenticated, service_role;

create or replace function public.public_claim_paid(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
begin
  select id into v_id from public.bookings where public_token = p_token and deleted_at is null;
  if v_id is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  return public.internal_claim_paid(v_id, null);
end $$;

-- ============================================================ owner_set_booking_status: is_public_source, confirmed_at/completed_at, tin cho khách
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
         cancel_reason = case when p_to = 'cancelled' then p_note else cancel_reason end,
         -- §2.4: lần đầu thợ chốt (không xoá khi huỷ về sau); thời điểm bấm completed
         confirmed_at = case when p_to = 'confirmed' then coalesce(confirmed_at, now()) else confirmed_at end,
         completed_at = case when p_to = 'completed' then now() else completed_at end
   where id = b.id;

  insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status, data)
  values (b.id, b.owner_id, 'owner', p_to, v_from, p_to,
          jsonb_strip_nulls(jsonb_build_object('amountVnd', p_amount_vnd, 'refundVnd', p_refund_vnd)));

  -- §7.1: chỉ booking app (có customer_id) nhận push; payload không PII
  if b.customer_id is not null and p_to = 'confirmed' then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'deposit_confirmed',
      'deposit_confirmed:' || b.id, jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at));
  elsif b.customer_id is not null and p_to = 'cancelled' then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'booking_cancelled',
      'booking_cancelled:' || b.id, jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at));
  end if;

  return jsonb_build_object('ok', true, 'status', p_to);
end $$;

-- ============================================================ owner_reschedule_booking: tin cho khách
create or replace function public.owner_reschedule_booking(p_booking_id uuid, p_new_starts_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  if b.customer_id is not null then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'booking_rescheduled',
      'booking_rescheduled:' || b.id || ':' || extract(epoch from p_new_starts_at)::bigint,
      jsonb_build_object('bookingId', b.id, 'startsAt', p_new_starts_at));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ owner_cancel_pending_bulk: huỷ cả app (§2.4)
create or replace function public.owner_cancel_pending_bulk(p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  with cancelled as (
    update public.bookings
       set status = 'cancelled', cancel_reason = 'bulk_cancel_pending'
     where owner_id = auth.uid() and status = 'awaiting_deposit' and public.is_public_source(source)
       and client_claimed_paid_at is null and created_at >= p_since and deleted_at is null
    returning id, owner_id, customer_id, starts_at
  ), ob as (
    insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
    select customer_id, 'customer', 'booking_cancelled', 'booking_cancelled:' || id,
           jsonb_build_object('bookingId', id, 'startsAt', starts_at)
      from cancelled where customer_id is not null
    on conflict (dedupe_key) do nothing
    returning 1
  ), ev as (
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
    select id, owner_id, 'owner', 'cancelled', 'awaiting_deposit', 'cancelled' from cancelled
    returning 1
  )
  select count(*) into n from ev;
  return jsonb_build_object('ok', true, 'cancelled', n);
end $$;

-- ============================================================ system_enqueue_hold_expiring: app + tin cho khách
create or replace function public.system_enqueue_hold_expiring() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
  m integer;
begin
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  select b.owner_id, 'hold_expiring', 'hold_expiring:' || b.id,
         jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at, 'holdExpiresAt', b.hold_expires_at)
    from public.bookings b
   where b.status = 'awaiting_deposit' and public.is_public_source(b.source) and b.deleted_at is null
     and b.hold_expires_at > now() and b.hold_expires_at <= now() + interval '1 hour'
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;

  insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
  select b.customer_id, 'customer', 'hold_expiring', 'hold_expiring_c:' || b.id,
         jsonb_build_object('bookingId', b.id, 'startsAt', b.starts_at, 'holdExpiresAt', b.hold_expires_at)
    from public.bookings b
   where b.status = 'awaiting_deposit' and b.customer_id is not null and b.deleted_at is null
     and b.hold_expires_at > now() and b.hold_expires_at <= now() + interval '1 hour'
  on conflict (dedupe_key) do nothing;
  get diagnostics m = row_count;
  return n + m;
end $$;

-- ============================================================ owner_block_customer / owner_unblock_customer (§5.4, BR-65)
create function public.owner_block_customer(p_booking_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  b public.bookings%rowtype;
  v_hash text;
  v_id uuid;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into b from public.bookings where id = p_booking_id and owner_id = v_uid and deleted_at is null;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_hash := public.internal_phone_hash(b.client_phone);

  select id into v_id from public.blocked_customers
   where owner_id = v_uid and (phone_hash = v_hash or (b.customer_id is not null and customer_id = b.customer_id))
   limit 1;
  if v_id is null then
    insert into public.blocked_customers (owner_id, customer_id, phone_hash)
    values (v_uid, b.customer_id, v_hash) returning id into v_id;
    insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
    values ('owner', v_uid, v_uid, 'customer_blocked', jsonb_build_object('blockId', v_id, 'bookingId', b.id));
  end if;
  -- Không đổi booking đang có; không báo cho khách.
  return jsonb_build_object('ok', true, 'blockId', v_id);
end $$;

create function public.owner_unblock_customer(p_block_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  delete from public.blocked_customers where id = p_block_id and owner_id = v_uid;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'customer_unblocked', jsonb_build_object('blockId', p_block_id));
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ customer_* RPC (§5.3)
-- Tên, SĐT không vào log/audit (chỉ id).
create function public.customer_ensure_profile(
  p_display_name text, p_phone text, p_terms_version text, p_device_hash text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  c public.customer_profiles%rowtype;
  v_name text := btrim(p_display_name);
  v_phone text := nullif(btrim(p_phone), '');
  v_constraint text;
begin
  if v_uid is null or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous) then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    return public.rpc_error('VALIDATION');
  end if;
  if p_terms_version is null or btrim(p_terms_version) = '' or char_length(p_terms_version) > 40
     or char_length(p_device_hash) > 128 then
    return public.rpc_error('VALIDATION');
  end if;

  select * into c from public.customer_profiles where id = v_uid for update;
  if found then
    if c.status <> 'active' then
      return public.rpc_error('FORBIDDEN');
    end if;
    begin
      -- Idempotent: không ghi đè tên; điều khoản chỉ khi chưa chấp nhận hoặc bản mới hơn; SĐT chỉ điền khi còn trống.
      update public.customer_profiles
         set terms_version = case when p_terms_version > terms_version then p_terms_version else terms_version end,
             accepted_terms_at = case when p_terms_version > terms_version then now() else accepted_terms_at end,
             phone = coalesce(phone, v_phone)
       where id = v_uid
      returning * into c;
    exception when unique_violation then
      return public.rpc_error('ALREADY_EXISTS') || jsonb_build_object('detail', 'PHONE_IN_USE');
    end;
  else
    if v_name is null or v_name = '' or char_length(v_name) > 80 then
      return public.rpc_error('VALIDATION');
    end if;
    begin
      insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at, device_hash)
      values (v_uid, v_name, v_phone, btrim(p_terms_version), now(), nullif(btrim(p_device_hash), ''))
      returning * into c;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'customer_profiles_pkey' then
        select * into c from public.customer_profiles where id = v_uid;
      else
        return public.rpc_error('ALREADY_EXISTS') || jsonb_build_object('detail', 'PHONE_IN_USE');
      end if;
    end;
    insert into public.audit_log (actor, actor_id, subject_user_id, action)
    values ('customer', v_uid, v_uid, 'customer_created');
  end if;

  return jsonb_build_object('ok', true, 'id', c.id, 'displayName', c.display_name, 'phone', c.phone,
    'isOwner', exists (select 1 from public.profiles where id = v_uid), 'termsAccepted', true);
end $$;

create function public.customer_get_me() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  c public.customer_profiles%rowtype;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into c from public.customer_profiles where id = v_uid;
  return jsonb_build_object('ok', true, 'id', c.id, 'displayName', c.display_name, 'phone', c.phone,
    'isOwner', exists (select 1 from public.profiles where id = v_uid),
    'pendingDeletion', c.deleted_at is not null,
    'notifyShootReminders', c.notify_shoot_reminders, 'notifyReviewPrompts', c.notify_review_prompts,
    'termsVersion', c.terms_version);
end $$;

-- §5.2: đặt lịch từ app. Danh tính từ auth.uid(); không trả publicToken/depositCode/tài khoản.
create function public.customer_create_booking(
  p_slug text, p_package_id uuid, p_starts_at timestamptz, p_contact jsonb,
  p_location text, p_note text, p_privacy_version text,
  p_client_request_id uuid default null, p_entry text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  c public.customer_profiles%rowtype;
  v_contact jsonb := case when jsonb_typeof(p_contact) = 'object' then p_contact else '{}'::jsonb end;
  v_phone text;
  v_name text;
  v_created timestamptz;
  v_wait integer;
  r jsonb;
  b public.bookings%rowtype;
begin
  if v_uid is null or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous) then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into c from public.customer_profiles where id = v_uid;
  if not found then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if c.status <> 'active' then
    return public.rpc_error('FORBIDDEN');
  end if;

  -- Chống gửi lặp (mất mạng): trả lại đúng booking, không tính hạn mức.
  if p_client_request_id is not null then
    select * into b from public.bookings
     where customer_id = v_uid and client_request_id = p_client_request_id;
    if found then
      return jsonb_build_object('ok', true, 'bookingId', b.id,
        'status', public.internal_effective_status(b.status, b.source, b.hold_expires_at),
        'holdExpiresAt', b.hold_expires_at, 'serverNow', now());
    end if;
  end if;

  if p_entry is not null and p_entry not in ('discovery', 'saved', 'deep_link') then
    return public.rpc_error('VALIDATION');
  end if;

  -- Tự đặt thợ của chính mình
  if exists (select 1 from public.profiles where slug = p_slug and id = v_uid) then
    return public.rpc_error('FORBIDDEN');
  end if;

  -- Tài khoản mới (< 10 phút) chưa được giữ lịch (D7)
  select created_at into v_created from auth.users where id = v_uid;
  if v_created > now() - interval '10 minutes' then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object(
      'retryAfterSec', greatest(1, ceil(extract(epoch from (v_created + interval '10 minutes' - now())))::int));
  end if;

  -- SĐT bắt buộc: lấy từ p_contact, mặc định từ hồ sơ; số di động Việt Nam E.164 (D17)
  v_phone := coalesce(nullif(btrim(v_contact ->> 'phone'), ''), c.phone);
  if v_phone is null or v_phone !~ '^\+84[35789][0-9]{8}$' then
    return public.rpc_error('VALIDATION') || jsonb_build_object('detail', 'PHONE_REQUIRED');
  end if;
  v_name := coalesce(nullif(btrim(v_contact ->> 'name'), ''), c.display_name);

  if not public.system_rate_limit('cbook:' || v_uid::text, 10, 3600) then
    select greatest(1, ceil(extract(epoch from (window_start + interval '3600 seconds' - now())))::int)
      into v_wait from public.rate_limits where key = 'cbook:' || v_uid::text;
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', coalesce(v_wait, 3600));
  end if;

  r := public.internal_create_booking(p_slug, p_package_id, p_starts_at,
         jsonb_build_object('name', v_name, 'phone', v_phone, 'zalo', nullif(btrim(v_contact ->> 'zalo'), '')),
         p_location, p_note, coalesce(p_privacy_version, c.terms_version), 'app', v_uid,
         p_client_request_id, p_entry);
  if (r ->> 'ok')::boolean is not true then
    return r;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'bookingId', r ->> 'bookingId',
    'status', r ->> 'status', 'holdExpiresAt', r ->> 'holdExpiresAt', 'serverNow', now()));
end $$;

-- Màn thanh toán: tài khoản ngân hàng chỉ trả ở đây, đúng chủ, còn hạn, cọc > 0 (BR-14, N6).
create function public.customer_get_booking_payment(p_booking_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  b public.bookings%rowtype;
  p public.profiles%rowtype;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into b from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null;
  if not found or b.deposit_vnd <= 0 then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into p from public.profiles where id = b.owner_id and status = 'active';
  if not found or p.bank_account_no is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  if b.status <> 'awaiting_deposit' or b.hold_expires_at <= now() then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  return jsonb_build_object('ok', true,
    'payment', jsonb_build_object('bankBin', p.bank_bin, 'accountNo', p.bank_account_no,
                                  'accountName', p.bank_account_name),
    'depositVnd', b.deposit_vnd, 'depositCode', b.deposit_code, 'holdExpiresAt', b.hold_expires_at,
    'serverNow', now(), 'clientClaimedPaid', b.client_claimed_paid_at is not null);
end $$;

create function public.customer_claim_paid(p_booking_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if not exists (select 1 from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null) then
    return public.rpc_error('NOT_FOUND');
  end if;
  return public.internal_claim_paid(p_booking_id, 'app');
end $$;

create function public.customer_list_bookings(
  p_scope text, p_cursor jsonb default null, p_limit integer default 20
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  v_cur_at timestamptz;
  v_cur_id uuid;
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if p_scope not in ('upcoming', 'past') or p_limit is null or p_limit < 1 or p_limit > 20 then
    return public.rpc_error('VALIDATION');
  end if;
  if p_cursor is not null then
    begin
      v_cur_at := (p_cursor ->> 'startsAt')::timestamptz;
      v_cur_id := (p_cursor ->> 'id')::uuid;
    exception when others then
      return public.rpc_error('VALIDATION');
    end;
  end if;

  with page as (
    select b.id, b.starts_at,
           row_number() over (order by case when p_scope = 'upcoming' then b.starts_at end asc,
                                       case when p_scope = 'past' then b.starts_at end desc, b.id) as rn,
           jsonb_build_object(
             'bookingId', b.id,
             'status', public.internal_effective_status(b.status, b.source, b.hold_expires_at),
             'packageName', b.package_name, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
             'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name,
                                                'avatar', p.avatar_url),
             'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd,
             'clientClaimedPaid', b.client_claimed_paid_at is not null,
             -- TODO(F): canReview/reviewed đọc từ review_eligible + reviews khi có bước F
             'canReview', false, 'reviewed', false) as item
      from public.bookings b
      join public.profiles p on p.id = b.owner_id
     where b.customer_id = v_uid and b.deleted_at is null
       and (((public.is_occupying(public.internal_effective_status(b.status, b.source, b.hold_expires_at))
              and b.ends_at >= now()) or b.starts_at >= now()) = (p_scope = 'upcoming'))
       and (p_cursor is null
            or (p_scope = 'upcoming' and (b.starts_at, b.id) > (v_cur_at, v_cur_id))
            or (p_scope = 'past' and (b.starts_at, b.id) < (v_cur_at, v_cur_id)))
     order by case when p_scope = 'upcoming' then b.starts_at end asc,
              case when p_scope = 'past' then b.starts_at end desc, b.id
     limit p_limit + 1
  )
  select coalesce(jsonb_agg(item order by rn) filter (where rn <= p_limit), '[]'::jsonb),
         (select jsonb_build_object('startsAt', x.starts_at, 'id', x.id) from page x
           where x.rn = p_limit and (select count(*) from page) > p_limit)
    into v_items, v_next
    from page;
  return jsonb_build_object('ok', true, 'items', v_items, 'nextCursor', v_next);
end $$;

create function public.customer_get_booking(p_booking_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  b public.bookings%rowtype;
  p public.profiles%rowtype;
  k public.packages%rowtype;
  v_status text;
  v_last timestamptz;
  v_anchor timestamptz;
  v_x13 boolean;
  v_summary_only boolean;
  v_contact boolean;
  v_paid bigint;
  v_refund bigint;
  v_refund_summary jsonb;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into b from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into p from public.profiles where id = b.owner_id;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  v_status := public.internal_effective_status(b.status, b.source, b.hold_expires_at);
  select max(created_at) into v_last from public.booking_events where booking_id = b.id and to_status is not null;
  -- X13: lịch expired/cancelled/no_show mà từng claimed/confirmed vẫn cho liên hệ 30 ngày kể từ mốc muộn hơn.
  v_x13 := v_status in ('expired', 'cancelled', 'no_show')
           and (b.client_claimed_paid_at is not null or b.confirmed_at is not null);
  v_anchor := case when v_x13 then greatest(b.ends_at, coalesce(v_last, b.ends_at)) else b.ends_at end;
  v_summary_only := now() > v_anchor + interval '30 days';   -- BR-14

  if v_summary_only then
    return jsonb_build_object('ok', true, 'summaryOnly', true, 'booking', jsonb_build_object(
      'bookingId', b.id, 'status', v_status, 'packageName', b.package_name, 'startsAt', b.starts_at,
      'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name)));
  end if;

  v_contact := v_status in ('awaiting_deposit', 'pending_confirmation', 'confirmed', 'completed') or v_x13;
  select * into k from public.packages where id = b.package_id;

  select coalesce(sum(amount_vnd) filter (where kind in ('deposit', 'balance')), 0),
         coalesce(sum(amount_vnd) filter (where kind = 'refund'), 0)
    into v_paid, v_refund from public.payments where booking_id = b.id;
  if v_status = 'cancelled' and v_paid > 0 then
    v_refund_summary := jsonb_build_object(
      'kind', case when v_refund >= v_paid then 'full' when v_refund > 0 then 'partial' else 'none' end,
      'amountVnd', v_refund);
  end if;

  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'booking', jsonb_build_object(
    'bookingId', b.id, 'status', v_status, 'serverNow', now(),
    'clientClaimedPaid', b.client_claimed_paid_at is not null,
    'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd, 'remainingVnd', b.total_vnd - b.deposit_vnd,
    'depositCode', case when v_status = 'awaiting_deposit' then b.deposit_code end,
    'canMarkShoot', (b.source = 'app' and b.status = 'confirmed' and b.confirmed_at is not null
                     and b.shoot_marked_by_customer_at is null
                     and now() >= b.ends_at + interval '7 days' and now() <= b.ends_at + interval '30 days'),
    'packageName', b.package_name, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
    'includes', case when k.id is not null then jsonb_strip_nulls(jsonb_build_object(
        'description', k.description, 'photoCount', k.photo_count, 'locationCount', k.location_count,
        'deliveryDays', k.delivery_days, 'extras', nullif(k.extras, '{}'))) end,
    'location', b.location, 'note', b.note, 'cancelPolicy', p.cancel_policy,
    'holdExpiresAt', case when v_status = 'awaiting_deposit' then b.hold_expires_at end,
    'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name,
                                       'phone', case when v_contact then p.phone end),
    'refundSummary', v_refund_summary,
    'history', coalesce((select jsonb_agg(jsonb_build_object('event', e.event, 'fromStatus', e.from_status,
                                                             'toStatus', e.to_status, 'at', e.created_at)
                                          order by e.created_at, e.id)
                           from public.booking_events e
                          where e.booking_id = b.id
                            and e.event in ('created', 'claimed_paid', 'confirmed', 'cancelled', 'rescheduled',
                                            'expired', 'completed', 'no_show', 'awaiting_deposit',
                                            'approval_expired', 'shoot_marked')), '[]'::jsonb))));
end $$;

create function public.customer_register_device(p_token text, p_platform text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  return public.internal_register_device(v_uid, p_token, p_platform);
end $$;

create function public.customer_unregister_device(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  -- Token của người khác: không làm gì, không lộ (ok:true).
  delete from public.device_tokens where expo_token = p_token and user_id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ grants
revoke all on function
  public.owner_block_customer(uuid), public.owner_unblock_customer(uuid),
  public.customer_ensure_profile(text, text, text, text), public.customer_get_me(),
  public.customer_create_booking(text, uuid, timestamptz, jsonb, text, text, text, uuid, text),
  public.customer_get_booking_payment(uuid), public.customer_claim_paid(uuid),
  public.customer_list_bookings(text, jsonb, integer), public.customer_get_booking(uuid),
  public.customer_register_device(text, text), public.customer_unregister_device(text)
from public, anon, authenticated;
grant execute on function
  public.owner_block_customer(uuid), public.owner_unblock_customer(uuid),
  public.customer_ensure_profile(text, text, text, text), public.customer_get_me(),
  public.customer_create_booking(text, uuid, timestamptz, jsonb, text, text, text, uuid, text),
  public.customer_get_booking_payment(uuid), public.customer_claim_paid(uuid),
  public.customer_list_bookings(text, jsonb, integer), public.customer_get_booking(uuid),
  public.customer_register_device(text, text), public.customer_unregister_device(text)
to authenticated;
