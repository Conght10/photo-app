-- Bước L `package_manual_approval` (docs/28 §2.5, §5.2; BR-80..BR-82, BR-14, BR-16, BR-76; P28-71..P28-75).
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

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
create function pg_temp.mk_customer(p_n integer, p_phone text) returns uuid language plpgsql as $$
begin
  insert into auth.users (id, email, aud, role, created_at)
  values (pg_temp.u(p_n), 'c' || p_n || '@t31.local', 'authenticated', 'authenticated', now() - interval '60 days');
  insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at)
  values (pg_temp.u(p_n), 'Khách ' || p_n, p_phone, 'v1', now());
  return pg_temp.u(p_n);
end $$;
create function pg_temp.done(p_owner uuid, p_cust uuid, p_phone text, p_days_ago integer) returns void language plpgsql as $$
declare v_client uuid;
begin
  insert into public.clients (owner_id, name, phone) values (p_owner, 'KH', p_phone) on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at, completed_at)
  values (p_owner, v_client, 'KH', p_phone, 'Gói cũ', 1000000, 300000,
    now() - make_interval(days => p_days_ago), now() - make_interval(days => p_days_ago) + interval '1 hour',
    'completed', 'app', p_cust, now(), 'v1', now() - make_interval(days => p_days_ago + 1), now() - make_interval(days => p_days_ago));
end $$;
create function pub(p_slug text, p_pkg uuid, p_at timestamptz, p_phone text) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  v := public.public_create_booking(p_slug, p_pkg, p_at, jsonb_build_object('name', 'Khách web', 'phone', p_phone), null, null, 'v1');
  return v || coalesce((select jsonb_build_object('bookingId', b.id) from public.bookings b where b.public_token = v ->> 'publicToken'), '{}'::jsonb);
end $$;
-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role, created_at)
  select pg_temp.u(310000 + n), 'o' || n || '@t31.local', 'authenticated', 'authenticated', now() - interval '90 days'
    from generate_series(1, 4) n;
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name, max_pending_holds) values
  (pg_temp.u(310001), 'photographer-t31a', 'T31A', null, 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A', 20),
  (pg_temp.u(310002), 'photographer-t31b', 'T31B', null, 'v1', now(), '970436', '0123456780', 'NGUYEN VAN B', 5),
  (pg_temp.u(310003), 'photographer-t31c', 'T31C', null, 'v1', now(), null, null, null, 20),
  (pg_temp.u(310004), 'photographer-t31d', 'T31D', null, 'v1', now(), null, null, null, 20);
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent, requires_approval) values
  (pg_temp.u(311001), pg_temp.u(310001), 'Duyệt tay', 1500000, 60, 30, true),
  (pg_temp.u(311002), pg_temp.u(310001), 'Duyệt tay miễn cọc', 500000, 60, 0, true),
  (pg_temp.u(311003), pg_temp.u(310001), 'Thường', 1000000, 60, 30, false),
  (pg_temp.u(311004), pg_temp.u(310002), 'Duyệt tay B', 1500000, 60, 30, true),
  (pg_temp.u(311005), pg_temp.u(310003), 'Thường C', 1000000, 60, 30, false),
  (pg_temp.u(311006), pg_temp.u(310004), 'Thường D', 1000000, 60, 30, false);
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select pg_temp.u(310000 + n), d, '06:00', '22:00' from generate_series(1, 4) n, generate_series(0, 6) d;
insert into public.photographer_verifications (owner_id, status) values
  (pg_temp.u(310001), 'approved'), (pg_temp.u(310003), 'approved'), (pg_temp.u(310004), 'approved');

select has_column('public', 'packages', 'requires_approval', 'packages.requires_approval exists');
select is((select column_default from information_schema.columns where table_name = 'packages' and column_name = 'requires_approval'),
  'false', 'default false (existing packages unchanged)');

-- ---------------------------------------------------------------- P28-71: web + duyệt tay
create temp table r (name text primary key, res jsonb);
grant all on r to authenticated;
insert into r values ('w1', pub('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(3, 10), '+84901310001'));
select is((select res ->> 'status' from r where name = 'w1'), 'pending_confirmation', 'P28-71 public booking on manual-approval package -> pending_confirmation');
select is((select (hold_expires_at is null)::text || ':' || (approval_expires_at between now() + interval '47 hours 59 minutes' and now() + interval '48 hours 1 minute')::text
             from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'w1')), 'true:true',
  'P28-71 no hold, approval_expires_at = now + 48h (BR-80)');
select is((select res ->> 'holdExpiresAt' from r where name = 'w1') is null, true, 'create response has no holdExpiresAt');
select is(public.public_get_booking((select res ->> 'publicToken' from r where name = 'w1')) -> 'booking' ? 'depositCode', false,
  'P28-71 /b/<token> read returns no depositCode while pending (BR-14)');
select is(public.public_get_booking((select res ->> 'publicToken' from r where name = 'w1')) -> 'booking' -> 'payment' is null
          or jsonb_typeof(public.public_get_booking((select res ->> 'publicToken' from r where name = 'w1')) -> 'booking' -> 'payment') = 'null',
  true, 'P28-71 /b/<token> read returns no bank/QR payment while pending (BR-14)');
select is(public.public_get_booking((select res ->> 'publicToken' from r where name = 'w1')) -> 'booking' ->> 'status', 'pending_confirmation', 'status shown as pending_confirmation');

insert into r values ('w0', pub('photographer-t31a', pg_temp.u(311002), pg_temp.at_vn(3, 14), '+84901310002'));
select is((select res ->> 'status' from r where name = 'w0'), 'pending_confirmation', 'P28-72 0% package with flag -> pending_confirmation (BR-16)');
select is((select approval_expires_at is null from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'w0')), true,
  'P28-72 0% package: no approval_expires_at');
insert into r values ('wn', pub('photographer-t31a', pg_temp.u(311003), pg_temp.at_vn(3, 17), '+84901310003'));
select is((select res ->> 'status' from r where name = 'wn'), 'awaiting_deposit', 'package without the flag keeps awaiting_deposit');

-- requiresApproval trong hồ sơ (true chỉ khi cờ và cọc > 0)
select is((select jsonb_object_agg(p ->> 'name', p -> 'requiresApproval') from jsonb_array_elements(public.public_get_profile('photographer-t31a') -> 'packages') p),
  '{"Duyệt tay": true, "Duyệt tay miễn cọc": false, "Thường": false}'::jsonb, 'requiresApproval true only when flag and deposit > 0');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(310003));
select is((select (p -> 'requiresApproval')::text from jsonb_array_elements(public.customer_get_photographer_page('photographer-t31a') -> 'packages') p
            where p ->> 'name' = 'Duyệt tay'), 'true', 'customer_get_photographer_page carries requiresApproval');
reset role;

-- ---------------------------------------------------------------- P28-75: hạn mức (BR-82)
select is(pg_temp.err(pub('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(4, 10), '+84901310001')), 'HOLD_LIMIT',
  'P28-75 same phone with a pending-approval booking -> HOLD_LIMIT (BR-05)');
insert into r select 'b' || n, pub('photographer-t31b', pg_temp.u(311004), pg_temp.at_vn(3, 6 + 2 * n), '+8490131001' || n) from generate_series(1, 5) n;
select is(pg_temp.err(pub('photographer-t31b', pg_temp.u(311004), pg_temp.at_vn(3, 18), '+84901310019')), 'HOLD_LIMIT',
  'P28-75 pending approvals count toward max_pending_holds (BR-06)');
select is((select count(*)::int from public.notifications_outbox where kind = 'hold_limit' and user_id = pg_temp.u(310002)), 1, 'hold_limit warning to the photographer');
update public.packages set requires_approval = false where id = pg_temp.u(311001);
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'w1')), 'pending_confirmation',
  'P28-75 turning the flag off does not change existing bookings');
update public.packages set requires_approval = true where id = pg_temp.u(311001);

-- ---------------------------------------------------------------- P28-73: thợ duyệt (web)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(310002));
select is(pg_temp.err(public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'w1'), 'awaiting_deposit')), 'NOT_FOUND',
  'P28-73 another photographer cannot approve');
select pg_temp.as_user(pg_temp.u(310001));
insert into r values ('ap1', public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'w1'), 'awaiting_deposit'));
reset role;
select is((select res ->> 'status' from r where name = 'ap1'), 'awaiting_deposit', 'P28-73 owner approves a public-source manual-approval booking');
select is((select (hold_expires_at between now() + interval '5 hours 59 minutes' and now() + interval '6 hours 1 minute')::text || ':' || (approval_expires_at is null)::text
             from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'w1')), 'true:true',
  'P28-73 hold counted from approval (hold_hours), approval_expires_at cleared (BR-81)');
select is((select count(*)::int from public.booking_events where booking_id = (select (res ->> 'bookingId')::uuid from r where name = 'w1')
            and event = 'awaiting_deposit' and from_status = 'pending_confirmation'), 1, 'P28-73 booking_events row written');
select is((select count(*)::int from public.notifications_outbox where kind = 'booking_approved_pay'
            and payload ->> 'bookingId' = (select res ->> 'bookingId' from r where name = 'w1')), 0, 'P28-73 no booking_approved_pay for a public-source booking');
select is(public.public_get_booking((select res ->> 'publicToken' from r where name = 'w1')) -> 'booking' -> 'payment' ->> 'accountNo', '0123456789',
  'after approval /b/<token> shows the bank account');
-- lịch 0% không được chuyển sang awaiting_deposit (không có bước cọc)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(310001));
select is(pg_temp.err(public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'w0'), 'awaiting_deposit')), 'INVALID_TRANSITION',
  'P28-73 0% booking cannot move to awaiting_deposit');
reset role;

-- ---------------------------------------------------------------- P28-72: app + bậc
select pg_temp.mk_customer(312001, '+84901312001');   -- returning
select pg_temp.done(pg_temp.u(310001), pg_temp.u(312001), '+84901312001', 5);
select pg_temp.mk_customer(312002, '+84901312002');   -- trusted: 5 completed / 3 verified owners
select pg_temp.done(pg_temp.u(310001), pg_temp.u(312002), '+84901312002', 50);
select pg_temp.done(pg_temp.u(310001), pg_temp.u(312002), '+84901312002', 49);
select pg_temp.done(pg_temp.u(310003), pg_temp.u(312002), '+84901312002', 40);
select pg_temp.done(pg_temp.u(310003), pg_temp.u(312002), '+84901312002', 39);
select pg_temp.done(pg_temp.u(310004), pg_temp.u(312002), '+84901312002', 30);
select is(public.customer_trust_level(pg_temp.u(312002), null) ->> 'level', 'trusted', 'fixture: customer is trusted');
select is(public.customer_trust_level(pg_temp.u(312001), pg_temp.u(310001)) ->> 'level', 'returning', 'fixture: customer is returning');

set local role authenticated;
select pg_temp.as_user(pg_temp.u(312001));
insert into r values ('ret', public.customer_create_booking('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(5, 10), '{}', null, null, 'v1'));
select pg_temp.as_user(pg_temp.u(312002));
insert into r values ('tr1', public.customer_create_booking('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(5, 13), '{}', null, null, 'v1'));
reset role;
select is((select res ->> 'status' from r where name = 'ret'), 'pending_confirmation', 'P28-72 returning customer + manual-approval package -> pending_confirmation');
select is((select (approval_expires_at is not null)::text from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'ret')), 'true',
  'P28-72 app booking gets approval_expires_at');
select is((select res ->> 'status' from r where name = 'tr1'), 'awaiting_deposit', 'P28-72 trusted + allow_trusted_direct = true -> awaiting_deposit (BR-76)');
update public.bookings set status = 'cancelled' where id = (select (res ->> 'bookingId')::uuid from r where name = 'tr1');
update public.profiles set allow_trusted_direct = false where id = pg_temp.u(310001);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(312002));
insert into r values ('tr2', public.customer_create_booking('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(5, 16), '{}', null, null, 'v1'));
reset role;
select is((select res ->> 'status' from r where name = 'tr2'), 'pending_confirmation', 'P28-72 trusted + allow_trusted_direct = false -> pending_confirmation');
-- duyệt lịch app: có outbox booking_approved_pay cho khách
set local role authenticated;
select pg_temp.as_user(pg_temp.u(310001));
insert into r values ('ap2', public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'ret'), 'awaiting_deposit'));
reset role;
select is((select res ->> 'status' from r where name = 'ap2'), 'awaiting_deposit', 'P28-73 owner approves an app-source manual-approval booking');
select is((select count(*)::int from public.notifications_outbox where kind = 'booking_approved_pay' and user_id = pg_temp.u(312001)), 1,
  'P28-73 booking_approved_pay only for app-source');

-- ---------------------------------------------------------------- P28-74: quá hạn duyệt => trống ngay
insert into r values ('s1', pub('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(7, 10), '+84901310021'));
update public.bookings set approval_expires_at = now() - interval '1 minute', created_at = now() - interval '49 hours'
 where id = (select (res ->> 'bookingId')::uuid from r where name = 's1');
select is((select count(*)::int from jsonb_array_elements(public.public_get_busy('photographer-t31a', pg_temp.at_vn(7, 0), pg_temp.at_vn(8, 0)) -> 'busy')), 0,
  'P28-74 public_get_busy treats an approval-expired pending booking as free at once');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(312001));
select is((select count(*)::int from jsonb_array_elements(public.customer_get_slots_data('photographer-t31a',
  (pg_temp.at_vn(7, 0) at time zone 'Asia/Ho_Chi_Minh')::date, (pg_temp.at_vn(7, 0) at time zone 'Asia/Ho_Chi_Minh')::date) -> 'busy')), 0,
  'P28-74 customer_get_slots_data likewise');
reset role;
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 's1')), 'pending_confirmation',
  'booking row still pending until something expires it (no cron yet)');
insert into r values ('s2', pub('photographer-t31a', pg_temp.u(311003), pg_temp.at_vn(7, 10), '+84901310022'));
select is((select res ->> 'ok' from r where name = 's2'), 'true', 'P28-74 new public booking into the expired-approval slot succeeds');
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 's1')), 'expired', 'old booking expired in-transaction');
select is((select count(*)::int from public.booking_events where booking_id = (select (res ->> 'bookingId')::uuid from r where name = 's1') and event = 'approval_expired'), 1,
  'approval_expired event written');
-- system_expire_holds
insert into r values ('s3', pub('photographer-t31a', pg_temp.u(311001), pg_temp.at_vn(9, 10), '+84901310023'));
update public.bookings set approval_expires_at = now() - interval '1 minute' where id = (select (res ->> 'bookingId')::uuid from r where name = 's3');
select is(public.system_expire_holds(pg_temp.u(310001)) >= 1, true, 'system_expire_holds returns the expired count');
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 's3')), 'expired', 'P28-74 system_expire_holds expires it');

select * from finish();
rollback;
