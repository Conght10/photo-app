-- Bước K `customer_trust` (docs/28 §2.19, §5.2, §5.4; D21, BR-75..BR-79; P28-62..P28-70).
-- Bước G (`photographer_verifications`) chưa có: bảng giả (owner_id, status) tạo TRONG transaction test để kiểm cách đếm
-- thợ đã xác minh; `internal_photographer_verified` đọc đúng hai cột này khi G tạo bảng thật (TODO(G)).
begin;
create extension if not exists pgtap with schema extensions;
select plan(87);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.at_vn(days integer, hours integer) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + make_interval(days => days, hours => hours))
         at time zone 'Asia/Ho_Chi_Minh'
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.mk_customer(p_n integer, p_phone text, p_age_days integer default 60) returns uuid
language plpgsql as $$
begin
  insert into auth.users (id, email, aud, role, created_at)
  values (pg_temp.u(p_n), 'c' || p_n || '@t24.local', 'authenticated', 'authenticated', now() - make_interval(days => p_age_days));
  insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at)
  values (pg_temp.u(p_n), 'Khách ' || p_n, p_phone, 'v1', now());
  return pg_temp.u(p_n);
end $$;
create function pg_temp.pb(p_owner uuid, p_cust uuid, p_phone text, p_status text, p_days_ago integer,
                           p_source text default 'app', p_claimed boolean default false) returns uuid
language plpgsql as $$
declare
  v_client uuid;
  v_id uuid;
begin
  insert into public.clients (owner_id, name, phone) values (p_owner, 'KH', p_phone) on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at, completed_at, client_claimed_paid_at)
  values (p_owner, v_client, 'KH', p_phone, 'Gói cũ', 1000000, 300000,
    now() - make_interval(days => p_days_ago), now() - make_interval(days => p_days_ago) + interval '1 hour',
    p_status, p_source, p_cust, now(), 'v1',
    case when p_status in ('completed', 'confirmed') then now() - make_interval(days => p_days_ago + 1) end,
    case when p_status = 'completed' then now() - make_interval(days => p_days_ago) end,
    case when p_claimed then now() - make_interval(days => p_days_ago + 1) end)
  returning id into v_id;
  return v_id;
end $$;
create function pg_temp.lvl(p_cust uuid, p_owner uuid default null) returns text language sql as $$
  select public.customer_trust_level(p_cust, p_owner) ->> 'level'
$$;
create function pg_temp.cnt(p_cust uuid, p_owner uuid default null) returns integer language sql as $$
  select (public.customer_trust_level(p_cust, p_owner) ->> 'completedCount')::int
$$;

-- ---------------------------------------------------------------- fixtures: thợ
insert into auth.users (id, email, aud, role, created_at)
  select pg_temp.u(242000 + n), 'o' || n || '@t24.local', 'authenticated', 'authenticated', now() - interval '90 days'
    from generate_series(1, 5) n;
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name) values
  (pg_temp.u(242001), 'photographer-t24a', 'T24A', null, 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A'),
  (pg_temp.u(242002), 'photographer-t24b', 'T24B', null, 'v1', now(), '970436', '0123456780', 'NGUYEN VAN B'),
  (pg_temp.u(242003), 'photographer-t24d', 'T24D', '+84900240004', 'v1', now(), null, null, null),
  (pg_temp.u(242004), 'photographer-t24e', 'T24E', null, 'v1', now(), null, null, null),
  (pg_temp.u(242005), 'photographer-t24f', 'T24F', null, 'v1', now(), null, null, null);
insert into public.packages (owner_id, name, price_vnd, duration_min, deposit_percent)
  select pg_temp.u(242000 + n), 'Chân dung', 1500000, 60, 30 from generate_series(1, 5) n;
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent) values
  (pg_temp.u(243002), pg_temp.u(242002), 'Gói miễn cọc', 500000, 60, 0);
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select pg_temp.u(242000 + n), d, '06:00', '22:00' from generate_series(1, 5) n, generate_series(0, 6) d;
-- G chưa có: bảng giả
create table public.photographer_verifications (owner_id uuid, status text);
insert into public.photographer_verifications values
  (pg_temp.u(242001), 'approved'), (pg_temp.u(242002), 'approved'), (pg_temp.u(242003), 'needs_recheck');

-- ---------------------------------------------------------------- bậc: new / returning / trusted (P28-63, P28-67)
select pg_temp.mk_customer(241001, '+84901240001');       -- trusted
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241001), '+84901240001', 'completed', 50 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241001), '+84901240001', 'completed', 40 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242003), pg_temp.u(241001), '+84901240001', 'completed', 30);
select is(pg_temp.lvl(pg_temp.u(241001)), 'trusted', 'P28-63 5 completed with 3 verified photographers, 60-day account, phone, clean -> trusted');
select is(pg_temp.cnt(pg_temp.u(241001)), 5, 'completedCount = 5');

select pg_temp.mk_customer(241002, '+84901240002');       -- chỉ 2 thợ
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241002), '+84901240002', 'completed', 50 + n) from generate_series(1, 3) n;
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241002), '+84901240002', 'completed', 40 + n) from generate_series(1, 2) n;
select is(pg_temp.lvl(pg_temp.u(241002)), 'returning', 'P28-63 only 2 photographers -> not trusted');

select pg_temp.mk_customer(241003, '+84901240003', 29);   -- tài khoản 29 ngày
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241003), '+84901240003', 'completed', 20 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241003), '+84901240003', 'completed', 10 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242003), pg_temp.u(241003), '+84901240003', 'completed', 5);
select is(pg_temp.lvl(pg_temp.u(241003)), 'returning', 'P28-63 account of 29 days -> not trusted');
update auth.users set created_at = now() - interval '31 days' where id = pg_temp.u(241003);
select is(pg_temp.lvl(pg_temp.u(241003)), 'trusted', 'P28-63 same history with a 31-day account -> trusted');

select pg_temp.mk_customer(241004, '+84901240004');       -- 1 no_show cách đây 100 ngày (trong 180, ngoài 90)
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241004), '+84901240004', 'completed', 50 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241004), '+84901240004', 'completed', 40 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242003), pg_temp.u(241004), '+84901240004', 'completed', 30);
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241004), '+84901240004', 'no_show', 100);
select is(pg_temp.lvl(pg_temp.u(241004)), 'returning', 'P28-63 one no_show within 180 days -> loses trusted, not restricted');

select pg_temp.mk_customer(241005, '+84901240005');       -- hết hạn sau khi đã báo chuyển cọc
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241005), '+84901240005', 'completed', 50 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241005), '+84901240005', 'completed', 40 + n) from generate_series(1, 2) n;
select pg_temp.pb(pg_temp.u(242003), pg_temp.u(241005), '+84901240005', 'completed', 30);
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241005), '+84901240005', 'expired', 100, 'app', true);
select is(pg_temp.lvl(pg_temp.u(241005)), 'returning', 'P28-63 expired-after-claimed within 180 days -> not trusted');

select is(pg_temp.lvl(pg_temp.mk_customer(241006, '+84901240006')), 'new', 'customer without completed bookings -> new');

-- BR-75/76: không đếm: thợ chưa xác minh, manual/public, chỉ shoot_marked, cùng SĐT thợ
select pg_temp.mk_customer(241007, '+84901240007');
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241007), '+84901240007', 'completed', 30);                  -- đếm
select pg_temp.pb(pg_temp.u(242004), pg_temp.u(241007), '+84901240007', 'completed', 31);                  -- thợ chưa xác minh
select pg_temp.pb(pg_temp.u(242002), null, '+84901240007', 'completed', 32, 'manual');                     -- manual
select pg_temp.pb(pg_temp.u(242002), null, '+84901240007', 'completed', 33, 'public');                     -- web
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241007), '+84901240007', 'confirmed', 34);
update public.bookings set shoot_marked_by_customer_at = now() where customer_id = pg_temp.u(241007) and status = 'confirmed';
select is(pg_temp.cnt(pg_temp.u(241007)), 1, 'P28-67 only app+completed+verified counted (manual/public/unverified/shoot_marked excluded)');
select pg_temp.mk_customer(241008, '+84900240004');       -- cùng SĐT với thợ D
select pg_temp.pb(pg_temp.u(242003), pg_temp.u(241008), '+84900240004', 'completed', 30);
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241008), '+84900240004', 'completed', 31);
select is(pg_temp.cnt(pg_temp.u(241008)), 1, 'P28-67 booking with a photographer sharing the customer phone is not counted (BR-76)');
update public.customer_profiles set device_hash = 'dev-same' where id in (pg_temp.u(241008), pg_temp.u(242002));
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at, device_hash)
  values (pg_temp.u(242002), 'Thợ B khách', null, 'v1', now(), 'dev-same') on conflict (id) do update set device_hash = 'dev-same';
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241008), '+84900240004', 'completed', 32);
select is(pg_temp.cnt(pg_temp.u(241008)), 1, 'P28-67 same device_hash as the photographer is not counted (BR-76)');

-- ngoại lệ khách cũ của thợ (P28-65)
select pg_temp.mk_customer(241009, '+84901240009');
select pg_temp.pb(pg_temp.u(242004), pg_temp.u(241009), '+84901240009', 'completed', 30);   -- thợ E chưa xác minh
select is(pg_temp.lvl(pg_temp.u(241009)), 'new', 'P28-65 general level new (unverified photographer does not count)');
select is(pg_temp.lvl(pg_temp.u(241009), pg_temp.u(242004)), 'returning', 'P28-65 returning for that photographer');
select is(pg_temp.cnt(pg_temp.u(241009), pg_temp.u(242004)), 1, 'P28-65 completedCount includes sessions with that photographer');
select is(pg_temp.lvl(pg_temp.u(241009), pg_temp.u(242002)), 'new', 'P28-65 still new for another photographer');

-- ---------------------------------------------------------------- hạ bậc (P28-69)
select pg_temp.mk_customer(241010, '+84901240010');       -- 2 no_show trong 90 ngày
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241010), '+84901240010', 'no_show', 10);
select is(pg_temp.lvl(pg_temp.u(241010)), 'new', 'one no_show is not restricted');
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241010), '+84901240010', 'no_show', 20);
select is(pg_temp.lvl(pg_temp.u(241010)), 'restricted', 'P28-69 two no_show within 90 days -> restricted');
update public.bookings set starts_at = starts_at - interval '100 days', ends_at = ends_at - interval '100 days'
 where customer_id = pg_temp.u(241010);
select is(pg_temp.lvl(pg_temp.u(241010)), 'new', 'P28-69 after the 90-day window restriction lapses by itself');

select pg_temp.mk_customer(241011, '+84901240011');       -- 3 lịch hết hạn liên tiếp
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241011), '+84901240011', 'expired', 5, 'app');
select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241011), '+84901240011', 'expired', 4, 'app');
select is(pg_temp.lvl(pg_temp.u(241011)), 'new', 'two expired in a row is not restricted');
select pg_temp.pb(pg_temp.u(242003), pg_temp.u(241011), '+84901240011', 'expired', 3, 'app');
select is(pg_temp.lvl(pg_temp.u(241011)), 'restricted', 'P28-69 three consecutive expired -> restricted');
select pg_temp.pb(pg_temp.u(242001), pg_temp.u(241011), '+84901240011', 'cancelled', 1, 'app');
select is(pg_temp.lvl(pg_temp.u(241011)), 'restricted', 'cancelled bookings are skipped in the streak');
update public.bookings set status = 'confirmed' where customer_id = pg_temp.u(241011) and starts_at > now() - interval '3.5 days' and status = 'expired';
select is(pg_temp.lvl(pg_temp.u(241011)), 'new', 'a non-expired latest booking breaks the streak');

select pg_temp.mk_customer(241012, '+84901240012');       -- bị 2 thợ chặn
insert into public.blocked_customers (owner_id, customer_id, phone_hash) values
  (pg_temp.u(242001), pg_temp.u(241012), null);
select is(pg_temp.lvl(pg_temp.u(241012)), 'new', 'blocked by one photographer is not restricted');
insert into public.blocked_customers (owner_id, customer_id, phone_hash) values
  (pg_temp.u(242002), null, public.internal_phone_hash('+84901240012'));
select is(pg_temp.lvl(pg_temp.u(241012)), 'restricted', 'P28-69 blocked by two photographers (by id and by phone hash) -> restricted');

select pg_temp.mk_customer(241013, '+84901240013');       -- vận hành áp restrict_customer
insert into public.moderation_actions (level, kind, subject_type, customer_id, reason_code, created_by)
  values (2, 'restrict_customer', 'customer', pg_temp.u(241013), 'TEST', pg_temp.u(242001));
select is(pg_temp.lvl(pg_temp.u(241013)), 'restricted', 'P28-69 active restrict_customer -> restricted (X10)');
update public.moderation_actions set active = false, revoked_at = now(), revoked_by = pg_temp.u(242001) where customer_id = pg_temp.u(241013);
select is(pg_temp.lvl(pg_temp.u(241013)), 'new', 'P28-69 revoked restrict_customer lifts the restriction immediately');

-- BR-76: xoá tài khoản bị hạn chế rồi tạo lại cùng SĐT vẫn hạn chế
update public.customer_profiles set status = 'deleted', deleted_at = now() where id = pg_temp.u(241012);
select pg_temp.mk_customer(241014, '+84901240012');
select is(pg_temp.lvl(pg_temp.u(241014)), 'restricted', 'P28-66 re-created account with the same phone stays restricted (BR-77)');

-- đặc quyền hàm tính bậc
select is((select bool_or(has_function_privilege(r, 'public.customer_trust_level(uuid,uuid)', 'execute'))
             from unnest(array['anon', 'authenticated', 'service_role']) r), false,
  'P28-69 customer_trust_level executable by no API role');

-- ---------------------------------------------------------------- P28-66: SĐT duy nhất
select is((select count(*)::int from pg_indexes where indexname = 'customer_profiles_phone_active'), 1, 'unique phone index exists (BR-76)');
select throws_ok($$insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at)
  values (pg_temp.u(241001) , 'dup', '+84901240006', 'v1', now())$$, '23505', null, 'P28-66 same phone on two active accounts rejected');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(241006));
select throws_ok($$update public.customer_profiles set phone = '+84901240001'$$, '23505', null, 'P28-66 direct phone update to a used number rejected');
reset role;
insert into auth.users (id, email, aud, role, created_at) values (pg_temp.u(241020), 'c20@t24.local', 'authenticated', 'authenticated', now() - interval '60 days');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(241020));
select is(public.customer_ensure_profile('Trùng SĐT', '+84901240001', 'v1') ->> 'detail', 'PHONE_IN_USE',
  'P28-66 ensure_profile with a used phone -> ALREADY_EXISTS detail PHONE_IN_USE');
select is(pg_temp.err(public.customer_ensure_profile('Trùng SĐT', '+84901240001', 'v1')), 'ALREADY_EXISTS', 'error code ALREADY_EXISTS');
reset role;
select is((select count(*)::int from public.customer_profiles where id = pg_temp.u(241020)), 0, 'no profile created on PHONE_IN_USE');

-- ---------------------------------------------------------------- P28-62: khách mới -> chờ duyệt
create temp table r (name text primary key, res jsonb);
grant all on r to authenticated;
insert into r select 'pk' || right(owner_id::text, 6), jsonb_build_object('id', id) from public.packages where deposit_percent = 30 and owner_id in (select id from public.profiles where slug like 'photographer-t24%');
create function pg_temp.pk(p_owner integer) returns uuid language sql stable as $$
  select (res ->> 'id')::uuid from r where name = 'pk' || p_owner::text
$$;
grant execute on function pg_temp.pk(integer) to authenticated;
insert into auth.users (id, email, aud, role, created_at) values
  (pg_temp.u(241030), 'c30@t24.local', 'authenticated', 'authenticated', now() - interval '60 days'),
  (pg_temp.u(241031), 'c31@t24.local', 'authenticated', 'authenticated', now() - interval '60 days');
select pg_temp.mk_customer(241032, '+84901240032');
select pg_temp.mk_customer(241033, '+84901240033');
delete from auth.users where id in (pg_temp.u(241030), pg_temp.u(241031));
select pg_temp.mk_customer(241030, '+84901240030');
select pg_temp.mk_customer(241031, '+84901240031');
insert into public.moderation_actions (level, kind, subject_type, customer_id, reason_code, created_by)
  values (2, 'restrict_customer', 'customer', pg_temp.u(241031), 'TEST', pg_temp.u(242001));

set local role authenticated;
select pg_temp.as_user(pg_temp.u(241006));
insert into r values ('new1', public.customer_create_booking('photographer-t24a', pg_temp.pk(242001),
  pg_temp.at_vn(3, 10), '{}', null, null, 'v1'));
select is((select res ->> 'status' from r where name = 'new1'), 'pending_confirmation', 'P28-62 new customer + package with deposit -> pending_confirmation (BR-75)');
select is((select res ? 'holdExpiresAt' from r where name = 'new1'), false, 'P28-62 no hold / no deposit code for level-forced approval');
select is(pg_temp.err(public.customer_get_booking_payment((select (res ->> 'bookingId')::uuid from r where name = 'new1'))), 'INVALID_TRANSITION',
  'P28-62 no payment details before the photographer approves');
select is(public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'new1')) -> 'booking' ? 'depositCode', false,
  'P28-62 no depositCode while pending');
select is(pg_temp.err(public.customer_create_booking('photographer-t24b', pg_temp.pk(242002),
  pg_temp.at_vn(3, 10), '{}', null, null, 'v1')), 'HOLD_LIMIT', 'P28-62 second booking while one is pending -> HOLD_LIMIT');
select is(public.customer_create_booking('photographer-t24b', pg_temp.pk(242002),
  pg_temp.at_vn(3, 10), '{}', null, null, 'v1') ->> 'scope', 'per_account', 'P28-62 scope per_account');
select is(public.customer_create_booking('photographer-t24b', pg_temp.pk(242002),
  pg_temp.at_vn(3, 10), '{}', null, null, 'v1') ->> 'existingBookingId', (select res ->> 'bookingId' from r where name = 'new1'),
  'existingBookingId = own pending booking');
reset role;
select is((select trust_level_at_booking || ':' || deposit_vnd::text || ':' || (hold_expires_at is null)::text
            from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'new1')), 'new:450000:true',
  'P28-62 trust_level_at_booking=new, deposit kept, no hold');
select ok((select approval_expires_at between now() + interval '47 hours 59 minutes' and now() + interval '48 hours 1 minute'
             from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'new1')),
  'approval_expires_at = now + 48h (APPROVAL_TTL_HOURS)');

-- thợ duyệt: pending -> awaiting_deposit, có hạn giữ và push booking_approved_pay (P28-70)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(242001));
insert into r values ('appr', public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'new1'), 'awaiting_deposit'));
select is((select res ->> 'status' from r where name = 'appr'), 'awaiting_deposit', 'P28-70 owner approves level-forced booking into awaiting_deposit');
select ok((select (res ->> 'holdExpiresAt')::timestamptz between now() + interval '5 hours 59 minutes' and now() + interval '6 hours 1 minute'
             from r where name = 'appr'), 'P28-70 hold_expires_at = now + owner hold_hours (BR-07/BR-09 from approval)');
select is(pg_temp.err(public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'new1'), 'awaiting_deposit')),
  'INVALID_TRANSITION', 'cannot approve into awaiting_deposit twice');
select pg_temp.as_user(pg_temp.u(241006));
select is((public.customer_get_booking_payment((select (res ->> 'bookingId')::uuid from r where name = 'new1')) -> 'payment' ->> 'accountNo'), '0123456789',
  'after approval the customer can see payment details');
reset role;
select is((select count(*)::int from public.notifications_outbox where kind = 'booking_approved_pay' and audience = 'customer'
            and user_id = pg_temp.u(241006) and payload ? 'holdExpiresAt'), 1, 'P28-70 outbox booking_approved_pay for the customer');
select is((select approval_expires_at is null from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'new1')), true,
  'approval_expires_at cleared after approval');

-- chỉ lịch bị ép duyệt theo bậc mới có chuyển này (web 0% / bậc khác -> INVALID_TRANSITION)
insert into r values ('web0', public.public_create_booking('photographer-t24b', pg_temp.u(243002), pg_temp.at_vn(6, 10),
  '{"name":"Web","phone":"+84909990024"}', null, null, 'privacy-v1'));
select is((select status from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'web0')), 'pending_confirmation',
  'P28-68 web booking of a 0% package stays pending (BR-16)');
select is((select (trust_level_at_booking is null and approval_expires_at is null and customer_id is null)
             from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'web0')), true,
  'P28-68 web booking has no trust level / approval expiry / customer');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(242002));
select is(pg_temp.err(public.owner_set_booking_status((select id from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'web0')), 'awaiting_deposit')),
  'INVALID_TRANSITION', 'P28-68 awaiting_deposit transition not available for web/non-forced bookings');
reset role;
insert into r values ('web30', public.public_create_booking('photographer-t24a', pg_temp.pk(242001), pg_temp.at_vn(6, 10),
  '{"name":"Web","phone":"+84909990025"}', null, null, 'privacy-v1'));
select is((select status from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'web30')), 'awaiting_deposit',
  'P28-68 web booking with deposit still awaiting_deposit (BR-79: bậc không áp dụng cho web)');

-- hết hạn chờ duyệt 48 giờ (§5.2)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(241030));
insert into r values ('exp1', public.customer_create_booking('photographer-t24a', pg_temp.pk(242001),
  pg_temp.at_vn(8, 10), '{}', null, null, 'v1'));
reset role;
select is((select res ->> 'status' from r where name = 'exp1'), 'pending_confirmation', 'second new customer pending');
update public.bookings set approval_expires_at = now() - interval '1 minute' where id = (select (res ->> 'bookingId')::uuid from r where name = 'exp1');
select is(public.system_expire_holds(), 1, '§5.2 system_expire_holds expires an unapproved level-forced booking');
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'exp1')), 'expired', 'status expired');
select is((select count(*)::int from public.booking_events where booking_id = (select (res ->> 'bookingId')::uuid from r where name = 'exp1')
            and event = 'approval_expired'), 1, 'event approval_expired recorded');
select is((select payload ->> 'reason' from public.notifications_outbox where kind = 'hold_expired' and user_id = pg_temp.u(241030)), 'approval',
  'customer notified (hold_expired, reason approval)');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(241030));
select is((public.customer_create_booking('photographer-t24a', pg_temp.pk(242001),
  pg_temp.at_vn(8, 10), '{}', null, null, 'v1') ->> 'ok')::boolean, true, '§5.2 slot and the 1-booking limit are released after expiry');
reset role;
-- lazy: thợ bấm duyệt khi đã quá hạn nhưng cron chưa chạy
update public.bookings set approval_expires_at = now() - interval '1 minute'
 where customer_id = pg_temp.u(241030) and status = 'pending_confirmation';
set local role authenticated;
select pg_temp.as_user(pg_temp.u(242001));
select is(pg_temp.err(public.owner_set_booking_status((select id from public.bookings where customer_id = pg_temp.u(241030) and status = 'pending_confirmation'), 'awaiting_deposit')),
  'INVALID_TRANSITION', '§5.2 owner cannot approve after the approval window (lazy expiry)');
reset role;
select is((select count(*)::int from public.bookings where customer_id = pg_temp.u(241030) and status = 'expired'), 2, 'lazy expiry marked the booking expired');
-- nhắc ở mốc 24 giờ
insert into r values ('rem', jsonb_build_object('id', (select pg_temp.pb(pg_temp.u(242002), pg_temp.u(241032), '+84901240032', 'pending_confirmation', -3))));
update public.bookings set created_at = now() - interval '25 hours', approval_expires_at = now() + interval '20 hours'
 where id = (select (res ->> 'id')::uuid from r where name = 'rem');
select is(public.system_enqueue_approval_reminders(), 1, '§5.2 owner reminded at the 24-hour mark');
select is(public.system_enqueue_approval_reminders(), 0, 'reminder is deduplicated');

-- ---------------------------------------------------------------- bậc quyết định trạng thái / giới hạn
set local role authenticated;
select pg_temp.as_user(pg_temp.u(241001));
insert into r values ('trusted', public.customer_create_booking('photographer-t24a', pg_temp.pk(242001),
  pg_temp.at_vn(4, 10), '{}', null, null, 'v1'));
select is((select res ->> 'status' from r where name = 'trusted'), 'awaiting_deposit', 'P28-63 trusted customer goes straight to awaiting_deposit');
select pg_temp.as_user(pg_temp.u(241002));
insert into r values ('ret', public.customer_create_booking('photographer-t24a', pg_temp.pk(242001),
  pg_temp.at_vn(5, 10), '{}', null, null, 'v1'));
select is((select res ->> 'status' from r where name = 'ret'), 'awaiting_deposit', 'returning customer follows the photographer/package setting');
reset role;
select is((select trust_level_at_booking from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'trusted')), 'trusted',
  'trust_level_at_booking=trusted recorded');
select is((select trust_level_at_booking from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'ret')), 'returning',
  'trust_level_at_booking=returning recorded');
-- P28-64: thợ ghi allow_trusted_direct qua column grant; không ghi được trust_level_at_booking
set local role authenticated;
select pg_temp.as_user(pg_temp.u(242001));
select lives_ok($$update public.profiles set allow_trusted_direct = false$$, 'P28-64 owner can write allow_trusted_direct');
select throws_ok($$update public.bookings set trust_level_at_booking = 'trusted'$$, '42501', null, 'P28-64 owner cannot write trust_level_at_booking');
select throws_ok($$update public.bookings set approval_expires_at = now()$$, '42501', null, 'owner cannot write approval_expires_at');
reset role;

-- hạn chế: 1 lịch chờ, scope restricted
set local role authenticated;
select pg_temp.as_user(pg_temp.u(241031));
select is((public.customer_create_booking('photographer-t24e', pg_temp.pk(242004),
  pg_temp.at_vn(3, 10), '{}', null, null, 'v1') ->> 'ok')::boolean, true, 'restricted customer can place one booking');
select is(public.customer_create_booking('photographer-t24f', pg_temp.pk(242005),
  pg_temp.at_vn(3, 10), '{}', null, null, 'v1') ->> 'scope', 'restricted', 'P28-12/P28-69 restricted account limited to one pending booking (scope=restricted)');
reset role;
select is((select trust_level_at_booking from public.bookings where customer_id = pg_temp.u(241031)), 'restricted', 'trust_level_at_booking=restricted');
select is((select status from public.bookings where customer_id = pg_temp.u(241031)), 'pending_confirmation', 'restricted -> always "Chờ thợ duyệt"');

-- ---------------------------------------------------------------- P28-70: owner_get_booking_trust, customer_get_me
set local role authenticated;
select pg_temp.as_user(pg_temp.u(242001));
insert into r values ('trust', public.owner_get_booking_trust(array[
  (select (res ->> 'bookingId')::uuid from r where name = 'new1'),
  (select (res ->> 'bookingId')::uuid from r where name = 'trusted'),
  (select id from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'web30')),
  (select id from public.bookings where owner_id = pg_temp.u(242001) and customer_id = pg_temp.u(241031) limit 1),
  (select id from public.bookings where customer_id = pg_temp.u(241031) limit 1)]));
select is(jsonb_array_length((select res -> 'items' from r where name = 'trust')), 2,
  'P28-70 only own bookings with a customer_id (web / other photographers excluded)');
select is((select array_agg(distinct k order by k) from r, jsonb_array_elements(res -> 'items') i, jsonb_object_keys(i -> 'customerTrust') k where name = 'trust'),
  array['completedCount', 'level'], 'P28-70 only level + completedCount (no distinctOwners)');
select is((select array_agg(distinct k order by k) from r, jsonb_array_elements(res -> 'items') i, jsonb_object_keys(i) k where name = 'trust'),
  array['bookingId', 'customerTrust'], 'P28-70 no owner_id/dates/names in the item');
select is((select i -> 'customerTrust' ->> 'level' from r, jsonb_array_elements(res -> 'items') i
            where name = 'trust' and i ->> 'bookingId' = (select res ->> 'bookingId' from r where name = 'trusted')), 'trusted', 'label reflects the customer level');
select is((select (i -> 'customerTrust' ->> 'completedCount')::int from r, jsonb_array_elements(res -> 'items') i
            where name = 'trust' and i ->> 'bookingId' = (select res ->> 'bookingId' from r where name = 'trusted')), 5, 'completedCount 5');
select is(pg_temp.err(public.owner_get_booking_trust(array[]::uuid[])), 'VALIDATION', 'empty list -> VALIDATION');
select is(pg_temp.err(public.owner_get_booking_trust((select array_agg(gen_random_uuid()) from generate_series(1, 101)))), 'LIMIT_REACHED', '> 100 ids -> LIMIT_REACHED');
select pg_temp.as_user(pg_temp.u(241001));
select is(pg_temp.err(public.owner_get_booking_trust(array[gen_random_uuid()])), 'NOT_FOUND', 'customer (no photographer profile) cannot use owner_get_booking_trust');
select is((public.customer_get_me() -> 'trust' ->> 'level'), 'trusted', 'P28-70 customer_get_me returns own trust');
select is((public.customer_get_me() -> 'trust') ? 'nextLevel', false, 'trusted customer has no nextLevel');
select pg_temp.as_user(pg_temp.u(241006));
select is((public.customer_get_me() -> 'trust' ->> 'nextLevel'), 'trusted', 'new customer sees the next level');
select is((select array_agg(k order by k) from jsonb_object_keys(public.customer_get_me() -> 'trust' -> 'progress') k),
  array['accountDays', 'completed', 'distinctOwners'], 'progress: completed / distinctOwners / accountDays');
select ok((public.customer_get_me() -> 'trust' -> 'progress' ->> 'accountDays')::int >= 59, 'accountDays computed from the account creation date');
reset role;

select * from finish();
rollback;
