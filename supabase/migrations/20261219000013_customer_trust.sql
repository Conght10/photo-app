-- Bước K `customer_trust` (docs/28 §2.16, §2.19, §5.2, §5.4, §7.1, §9.2; D21, BR-75..BR-79; P28-62..P28-70).
-- Phụ thuộc: E (migration trước). G (`photographer_verifications`) và I (`admin_*` ghi `restrict_customer`) CHƯA có:
--   TODO(G): bậc chỉ đếm lịch với thợ đã xác minh (BR-75). Bảng chưa tồn tại → `internal_photographer_verified` trả false
--            (không thợ nào "đã xác minh" → chưa ai lên `returning`/`trusted` theo đường chung; chỉ còn ngoại lệ khách
--            cũ của chính thợ). Khi G tạo bảng, hàm tự đọc `photographer_verifications(owner_id, status)` (không cần
--            sửa migration này; G phải giữ tên cột `owner_id`, `status in ('approved','needs_recheck')`).
--   TODO(I): `moderation_actions` đã có từ bước C nên đọc `restrict_customer` ngay bây giờ; chỉ còn thiếu RPC vận hành
--            `admin_apply/revoke_moderation_action` để TẠO/gỡ hàng (bước I).

-- ============================================================ hằng (bản SQL; bản TS ở packages/shared/src/constants.ts — đổi phải đồng bộ hai nơi, Q8)
create function public.internal_trust_param(p_name text) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case p_name
    when 'TRUST_MIN_COMPLETED' then 5
    when 'TRUST_MIN_DISTINCT_OWNERS' then 3
    when 'TRUST_MIN_ACCOUNT_DAYS' then 30
    when 'TRUST_CLEAN_DAYS' then 180
    when 'RESTRICT_WINDOW_DAYS' then 90
    when 'RESTRICT_MIN_NO_SHOW' then 2
    when 'RESTRICT_MIN_EXPIRED_STREAK' then 3
    when 'RESTRICT_MIN_BLOCKING_OWNERS' then 2
    when 'TRUST_HOLD_LIMIT_NEW' then 1
    when 'HOLD_LIMIT_PER_ACCOUNT' then 3
    when 'APPROVAL_TTL_HOURS' then 48
  end
$$;
revoke all on function public.internal_trust_param(text) from public, anon, authenticated, service_role;

-- ============================================================ cột và chỉ mục
alter table public.profiles add column allow_trusted_direct boolean not null default true;
grant update (allow_trusted_direct) on public.profiles to authenticated;

alter table public.bookings
  add column trust_level_at_booking text check (trust_level_at_booking in ('new', 'returning', 'trusted', 'restricted')),
  add column approval_expires_at timestamptz;     -- §5.2: hạn chờ duyệt của lịch bậc Mới/Hạn chế (created_at + 48 giờ)
create index bookings_customer_status on public.bookings (customer_id, status, starts_at desc)
  where customer_id is not null;
create index bookings_phone_status on public.bookings (client_phone, status, starts_at desc);
create index bookings_approval on public.bookings (approval_expires_at)
  where status = 'pending_confirmation' and approval_expires_at is not null;
create index moderation_actions_restrict_customer on public.moderation_actions (customer_id)
  where kind = 'restrict_customer' and active;

-- BR-76: một SĐT chỉ gắn một tài khoản khách hoạt động. Dọn trùng cũ (giữ tài khoản tạo sớm nhất) rồi mới tạo index.
update public.customer_profiles c set phone = null
 where c.phone is not null and c.status in ('active', 'suspended')
   and exists (select 1 from public.customer_profiles o
                where o.phone = c.phone and o.status in ('active', 'suspended')
                  and (o.created_at, o.id) < (c.created_at, c.id));
create unique index customer_profiles_phone_active on public.customer_profiles (phone)
  where phone is not null and status in ('active', 'suspended');

-- ============================================================ bậc tin cậy (§2.19)
-- Thợ có xác minh hiệu lực? TODO(G): bảng photographer_verifications chưa có → false (xem ghi chú đầu file).
create function public.internal_photographer_verified(p_owner uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v boolean := false;
begin
  if to_regclass('public.photographer_verifications') is null then
    return false;
  end if;
  execute 'select exists (select 1 from public.photographer_verifications
                           where owner_id = $1 and status in (''approved'', ''needs_recheck''))'
    into v using p_owner;
  return coalesce(v, false);
end $$;
revoke all on function public.internal_photographer_verified(uuid) from public, anon, authenticated, service_role;

create function public.customer_trust_level(p_customer_id uuid, p_owner_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  cp public.customer_profiles%rowtype;
  v_ids uuid[];
  v_phone text;
  v_hash text;
  v_win interval;
  v_noshow integer;
  v_streak boolean;
  v_blockers integer;
  v_mod boolean;
  v_completed integer := 0;
  v_owners integer := 0;
  v_with_owner integer := 0;
  v_extra integer := 0;
  v_acct_days integer;
  v_clean boolean;
  v_level text;
begin
  select * into cp from public.customer_profiles where id = p_customer_id;
  if not found then
    return jsonb_build_object('level', 'new', 'completedCount', 0, 'distinctOwners', 0);
  end if;
  v_phone := cp.phone;
  v_hash := case when v_phone is not null then public.internal_phone_hash(v_phone) end;
  -- BR-76: danh tính = các tài khoản cùng SĐT (kể cả đã xoá) + lịch theo client_phone, nên xoá-tạo-lại không tẩy được lịch sử
  select array_agg(id) into v_ids from public.customer_profiles
   where id = p_customer_id or (v_phone is not null and phone = v_phone);
  v_win := make_interval(days => public.internal_trust_param('RESTRICT_WINDOW_DAYS'));

  -- (a) ≥ 2 no_show trong 90 ngày
  select count(*) into v_noshow from public.bookings b
   where b.source = 'app' and b.status = 'no_show' and b.deleted_at is null and b.starts_at >= now() - v_win
     and (b.customer_id = any (v_ids) or (v_phone is not null and b.client_phone = v_phone));
  -- (b) ba lịch app gần nhất (bỏ cancelled) đều expired
  select coalesce(count(*) = public.internal_trust_param('RESTRICT_MIN_EXPIRED_STREAK') and bool_and(t.status = 'expired'), false)
    into v_streak
    from (select b.status from public.bookings b
           where b.source = 'app' and b.status <> 'cancelled' and b.deleted_at is null and b.created_at >= now() - v_win
             and (b.customer_id = any (v_ids) or (v_phone is not null and b.client_phone = v_phone))
           order by b.created_at desc limit public.internal_trust_param('RESTRICT_MIN_EXPIRED_STREAK')) t;
  -- (c) bị ≥ 2 thợ khác nhau chặn (theo customer_id hoặc băm SĐT)
  select count(distinct bc.owner_id) into v_blockers from public.blocked_customers bc
   where bc.created_at >= now() - v_win
     and (bc.customer_id = any (v_ids) or (v_hash is not null and bc.phone_hash = v_hash));
  -- (d) vận hành áp restrict_customer đang hiệu lực (X10). TODO(I): RPC vận hành tạo/gỡ hàng chưa có.
  select exists (select 1 from public.moderation_actions m
                  where m.kind = 'restrict_customer' and m.active and m.customer_id = any (v_ids)
                    and (m.expires_at is null or m.expires_at > now())) into v_mod;

  if v_noshow >= public.internal_trust_param('RESTRICT_MIN_NO_SHOW') or v_streak
     or v_blockers >= public.internal_trust_param('RESTRICT_MIN_BLOCKING_OWNERS') or v_mod then
    -- Hạn chế: không có ngoại lệ khách cũ; vẫn trả số buổi đã đếm để hiển thị
    v_level := 'restricted';
  end if;

  -- BR-75/76: chỉ lịch app `completed` (thợ bấm), thợ đã xác minh, không cùng SĐT/device_hash với thợ
  select count(*), count(distinct b.owner_id) into v_completed, v_owners
    from public.bookings b
   where b.source = 'app' and b.status = 'completed' and b.deleted_at is null
     and (b.customer_id = any (v_ids) or (v_phone is not null and b.client_phone = v_phone))
     and public.internal_photographer_verified(b.owner_id)
     and not exists (select 1 from public.profiles o where o.id = b.owner_id and o.phone = b.client_phone)
     and not exists (select 1 from public.customer_profiles op
                      where op.id = b.owner_id and cp.device_hash is not null and op.device_hash = cp.device_hash);

  -- Ngoại lệ khách cũ của chính thợ: buổi completed với thợ này (kể cả khi thợ chưa xác minh)
  if p_owner_id is not null then
    select count(*) into v_with_owner from public.bookings b
     where b.source = 'app' and b.status = 'completed' and b.deleted_at is null and b.owner_id = p_owner_id
       and (b.customer_id = any (v_ids) or (v_phone is not null and b.client_phone = v_phone))
       and not exists (select 1 from public.profiles o where o.id = b.owner_id and o.phone = b.client_phone)
       and not exists (select 1 from public.customer_profiles op
                        where op.id = b.owner_id and cp.device_hash is not null and op.device_hash = cp.device_hash);
    if not public.internal_photographer_verified(p_owner_id) then
      v_extra := v_with_owner;     -- thợ đã xác minh thì các buổi này đã nằm trong v_completed
    end if;
  end if;

  if v_level is null then
    select floor(extract(epoch from (now() - u.created_at)) / 86400)::integer into v_acct_days
      from auth.users u where u.id = p_customer_id;
    v_clean := not exists (
      select 1 from public.bookings b
       where b.source = 'app' and b.deleted_at is null
         and (b.customer_id = any (v_ids) or (v_phone is not null and b.client_phone = v_phone))
         and ((b.status = 'no_show' and b.starts_at >= now() - make_interval(days => public.internal_trust_param('TRUST_CLEAN_DAYS')))
              or (b.status = 'expired' and b.client_claimed_paid_at is not null
                  and b.created_at >= now() - make_interval(days => public.internal_trust_param('TRUST_CLEAN_DAYS')))));
    if v_completed >= public.internal_trust_param('TRUST_MIN_COMPLETED')
       and v_owners >= public.internal_trust_param('TRUST_MIN_DISTINCT_OWNERS')
       and coalesce(v_acct_days, 0) >= public.internal_trust_param('TRUST_MIN_ACCOUNT_DAYS')
       and v_phone is not null and v_clean then
      v_level := 'trusted';
    elsif v_with_owner > 0 or v_completed >= 1 then
      v_level := 'returning';
    else
      v_level := 'new';
    end if;
  end if;

  return jsonb_build_object('level', v_level, 'completedCount', v_completed + v_extra, 'distinctOwners', v_owners);
end $$;
revoke all on function public.customer_trust_level(uuid, uuid) from public, anon, authenticated, service_role;

-- ============================================================ system_expire_holds: thêm hết hạn chờ duyệt (§5.2)
create or replace function public.system_expire_holds(p_owner uuid default null) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  with expired as (
    update public.bookings b
       set status = 'expired', approval_expires_at = null
      from (select id, status as old_status from public.bookings
             where ((status = 'awaiting_deposit' and public.is_public_source(source) and hold_expires_at <= now())
                    or (status = 'pending_confirmation' and approval_expires_at <= now()))
               and (p_owner is null or owner_id = p_owner)) o
     where b.id = o.id and b.status = o.old_status
    returning b.id, b.owner_id, b.customer_id, b.starts_at, o.old_status
  ), ev as (
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
    select id, owner_id, 'system',
           case when old_status = 'awaiting_deposit' then 'expired' else 'approval_expired' end,
           old_status, 'expired'
      from expired
    returning 1
  ), ob as (
    insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
    select customer_id, 'customer', 'hold_expired', 'hold_expired:' || id,
           jsonb_build_object('bookingId', id, 'startsAt', starts_at)
             || case when old_status = 'pending_confirmation' then jsonb_build_object('reason', 'approval')
                     else '{}'::jsonb end
      from expired where customer_id is not null
    on conflict (dedupe_key) do nothing
    returning 1
  )
  select count(*) into n from ev;
  return n;
end $$;

-- Nhắc thợ ở mốc 24 giờ chưa duyệt lịch bậc Mới/Hạn chế (§5.2); dùng kind pending_reminder sẵn có.
create function public.system_enqueue_approval_reminders() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  select b.owner_id, 'pending_reminder', 'approval_reminder:' || b.id, jsonb_build_object('bookingId', b.id)
    from public.bookings b
   where b.status = 'pending_confirmation' and b.deleted_at is null and b.approval_expires_at is not null
     and b.created_at <= now() - interval '24 hours' and b.approval_expires_at > now()
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.system_enqueue_approval_reminders() from public, anon, authenticated;
grant execute on function public.system_enqueue_approval_reminders() to service_role;

-- Không thêm job cron riêng (pgTAP 03 đếm đúng 11 job): gọi từ job nhắc chờ duyệt hằng giờ có sẵn
-- (`shotbook-pending-reminder`, BR-16), cùng kind `pending_reminder`.
create or replace function public.system_enqueue_pending_reminders() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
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
  return n + public.system_enqueue_approval_reminders();
end $$;

-- ============================================================ internal_create_booking: bậc tin cậy (BR-75..77, BR-79)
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
  if v_app and v_level in ('new', 'restricted') then
    -- Luôn "Chờ thợ duyệt" bất kể cọc của gói; không có hạn giữ cho tới khi thợ duyệt; hết hạn chờ duyệt 48 giờ.
    v_status := 'pending_confirmation';
    v_hold := null;
    v_approval := now() + make_interval(hours => public.internal_trust_param('APPROVAL_TTL_HOURS'));
  end if;
  -- `trusted` + profiles.allow_trusted_direct: đi thẳng awaiting_deposit. Hiện chưa có cài đặt "thợ duyệt tay"
  -- cho gói cọc > 0 (mọi gói cọc > 0 đã vào awaiting_deposit) nên trusted/returning cùng đường mặc định ở trên.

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

-- ============================================================ owner_set_booking_status: pending → awaiting_deposit (D21), approval hết hạn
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
  -- Chỉ lịch bị ép duyệt theo bậc (cọc > 0) mới chuyển sang chờ cọc; lịch khác không có bước này (D21).
  if p_to = 'awaiting_deposit'
     and (b.deposit_vnd <= 0 or b.trust_level_at_booking is null or b.trust_level_at_booking not in ('new', 'restricted')) then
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

-- ============================================================ owner_get_booking_trust (§5.4, BR-78)
create function public.owner_get_booking_trust(p_booking_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_items jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_booking_ids is null or cardinality(p_booking_ids) = 0 then
    return public.rpc_error('VALIDATION');
  end if;
  if cardinality(p_booking_ids) > 100 then
    return public.rpc_error('LIMIT_REACHED');
  end if;
  -- Chỉ nhãn + số buổi: không distinctOwners, không thợ khác, không ngày (BR-78).
  select coalesce(jsonb_agg(jsonb_build_object(
           'bookingId', b.id,
           'customerTrust', jsonb_build_object('level', t.trust ->> 'level',
                                                'completedCount', (t.trust ->> 'completedCount')::int))), '[]'::jsonb)
    into v_items
    from public.bookings b
    cross join lateral (select public.customer_trust_level(b.customer_id, v_uid) as trust) t
   where b.id = any (p_booking_ids) and b.owner_id = v_uid and b.deleted_at is null and b.customer_id is not null;
  return jsonb_build_object('ok', true, 'items', v_items);
end $$;

-- ============================================================ customer_get_me + trust (§5.3, BR-78)
create or replace function public.customer_get_me() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  c public.customer_profiles%rowtype;
  v_t jsonb;
  v_days integer;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into c from public.customer_profiles where id = v_uid;
  v_t := public.customer_trust_level(v_uid, null);
  select floor(extract(epoch from (now() - u.created_at)) / 86400)::integer into v_days from auth.users u where u.id = v_uid;
  return jsonb_build_object('ok', true, 'id', c.id, 'displayName', c.display_name, 'phone', c.phone,
    'isOwner', exists (select 1 from public.profiles where id = v_uid),
    'pendingDeletion', c.deleted_at is not null,
    'notifyShootReminders', c.notify_shoot_reminders, 'notifyReviewPrompts', c.notify_review_prompts,
    'termsVersion', c.terms_version,
    'trust', jsonb_strip_nulls(jsonb_build_object(
      'level', v_t ->> 'level', 'completedCount', (v_t ->> 'completedCount')::int,
      'distinctOwners', (v_t ->> 'distinctOwners')::int,
      'nextLevel', case when v_t ->> 'level' in ('new', 'returning') then 'trusted' end,
      'progress', case when v_t ->> 'level' in ('new', 'returning') then jsonb_build_object(
        'completed', (v_t ->> 'completedCount')::int, 'distinctOwners', (v_t ->> 'distinctOwners')::int,
        'accountDays', coalesce(v_days, 0)) end)));
end $$;

-- ============================================================ grants
revoke all on function public.owner_get_booking_trust(uuid[]) from public, anon, authenticated;
grant execute on function public.owner_get_booking_trust(uuid[]) to authenticated;
