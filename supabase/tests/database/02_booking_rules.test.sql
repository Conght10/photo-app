-- Quy tắc nghiệp vụ BR-xx: docs/12-business-flows.md
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at,
                             bank_bin, bank_account_no, bank_account_name) values
  ('00000000-0000-0000-0000-00000000000a', 'photographer-a', 'A', 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A'),
  ('00000000-0000-0000-0000-00000000000b', 'photographer-b', 'B', 'v1', now(), null, null, null);
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Chân dung', 1500000, 60, 30);
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select '00000000-0000-0000-0000-00000000000a', d, '06:00', '22:00' from generate_series(0, 6) d;
insert into public.clients (owner_id, name, phone, note) values
  ('00000000-0000-0000-0000-00000000000a', 'Tên cũ', '+84909999999', 'ghi chú riêng của thợ');

-- t1 = 10:00 giờ VN, 3 ngày sau
create function pg_temp.t1() returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + interval '3 days 10 hours')
         at time zone 'Asia/Ho_Chi_Minh'
$$;
create function pg_temp.book(p_phone text, p_start timestamptz, p_name text default 'Khách') returns jsonb
language sql as $$
  select public.public_create_booking('photographer-a', '00000000-0000-0000-0000-0000000000a1',
    p_start, jsonb_build_object('name', p_name, 'phone', p_phone), null, null, 'privacy-v1')
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;

create temp table r (name text primary key, res jsonb);
grant all on r to authenticated;

-- ---------------------------------------------------------------- tạo booking & tiền (BR-01)
insert into r values ('r1', pg_temp.book('+84901000001', pg_temp.t1()));
select is((select (res ->> 'ok')::boolean from r where name = 'r1'), true, 'public booking succeeds');
select is((select deposit_vnd from public.bookings b join r on r.res ->> 'publicToken' = b.public_token
            where r.name = 'r1'), 450000::bigint, 'deposit computed on server (BR-01)');
select is((select status from public.bookings b join r on r.res ->> 'publicToken' = b.public_token
            where r.name = 'r1'), 'awaiting_deposit', 'status awaiting_deposit');
select is((select hold_expires_at from public.bookings b join r on r.res ->> 'publicToken' = b.public_token
            where r.name = 'r1'), now() + interval '6 hours', 'default hold is 6 hours (BR-09)');
select is((select count(*)::int from public.notifications_outbox
            where kind = 'booking_created' and user_id = '00000000-0000-0000-0000-00000000000a'), 1,
  'owner notified via outbox');

-- ---------------------------------------------------------------- chặn giờ (BR-02, BR-03, BR-04)
select is(pg_temp.err(pg_temp.book('+84901000002', pg_temp.t1() + interval '30 minutes')), 'SLOT_TAKEN',
  'overlapping slot rejected');
select is(pg_temp.err(pg_temp.book('+84901000002', now() + interval '1 hour')), 'TOO_SOON',
  'minimum notice enforced (BR-04)');
select is(pg_temp.err(pg_temp.book('+84901000002', pg_temp.t1() + interval '13 hours')), 'SLOT_TAKEN',
  'outside availability rejected (23:00 local)');
select is(pg_temp.err(pg_temp.book('+84901000002', now() + interval '200 days')), 'TOO_FAR',
  'more than 180 days ahead rejected');
select is(pg_temp.err(public.public_create_booking('photographer-a', '00000000-0000-0000-0000-0000000000a1',
    pg_temp.t1() + interval '4 hours', '{"name":"X","phone":"0901"}', null, null, 'privacy-v1')), 'VALIDATION',
  'invalid phone rejected');
select is(pg_temp.err(pg_temp.book('+84901000002', pg_temp.t1()) || '{}'), 'SLOT_TAKEN', 'same start rejected');

-- ---------------------------------------------------------------- BR-05: 1 lịch chờ / SĐT / thợ
select is(pg_temp.err(pg_temp.book('+84901000001', pg_temp.t1() + interval '3 hours')), 'HOLD_LIMIT',
  'same phone cannot hold two slots with the same photographer');

-- ---------------------------------------------------------------- BR-10: không ghi đè hồ sơ khách
insert into r values ('r10', pg_temp.book('+84909999999', pg_temp.t1() + interval '5 hours', 'Tên mới'));
select is((select (res ->> 'ok')::boolean from r where name = 'r10'), true, 'existing client can book');
select is((select name from public.clients where phone = '+84909999999'), 'Tên cũ',
  'public form does not overwrite client name (BR-10)');
select is((select note from public.clients where phone = '+84909999999'), 'ghi chú riêng của thợ',
  'public form does not touch owner notes');
select is((select client_name from public.bookings b join r on r.res ->> 'publicToken' = b.public_token
            where r.name = 'r10'), 'Tên mới', 'booking keeps the submitted name as snapshot');

-- ---------------------------------------------------------------- BR-07: hold quá hạn không chặn giờ
update public.bookings set hold_expires_at = now() - interval '1 minute'
 where public_token = (select res ->> 'publicToken' from r where name = 'r1');
select is((public.public_get_booking((select res ->> 'publicToken' from r where name = 'r1')) -> 'booking' ->> 'status'),
  'expired', 'stale hold is shown as expired before cron runs');
insert into r values ('r3', pg_temp.book('+84901000003', pg_temp.t1()));
select is((select (res ->> 'ok')::boolean from r where name = 'r3'), true,
  'slot of a stale hold can be booked (BR-07)');
select is((select status from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r1')),
  'expired', 'stale hold expired inside the booking transaction');
select is((select count(*)::int from public.booking_events where event = 'expired'), 1,
  'expiry recorded in booking_events');

-- ---------------------------------------------------------------- xem booking & BR-08 claim
select is((public.public_get_booking((select res ->> 'publicToken' from r where name = 'r3')) -> 'booking' -> 'payment' ->> 'accountNo'),
  '0123456789', 'payment info returned only for the booking awaiting deposit');
select is((public.public_get_booking((select res ->> 'publicToken' from r where name = 'r1')) -> 'booking' -> 'payment'),
  'null'::jsonb, 'no payment info for expired booking');
select is(pg_temp.err(public.public_get_booking('x' || repeat('y', 31))), 'NOT_FOUND', 'unknown token → NOT_FOUND');

select is((public.public_claim_paid((select res ->> 'publicToken' from r where name = 'r3')) ->> 'ok')::boolean, true,
  'claim paid succeeds');
select is((select hold_expires_at from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r3')),
  now() + interval '30 hours', 'first claim extends hold by 24h (BR-08)');
select public.public_claim_paid((select res ->> 'publicToken' from r where name = 'r3'));
select is((select hold_expires_at from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r3')),
  now() + interval '30 hours', 'second claim does not extend again');
select is((select status from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r3')),
  'awaiting_deposit', 'claim does not change status');

-- ---------------------------------------------------------------- BR-06: giới hạn lịch chờ / thợ
update public.profiles set max_pending_holds = 5 where slug = 'photographer-a';
-- đang có 2 lịch chờ (r3, r10); thêm 3 → 5
select pg_temp.book('+8490200000' || i, pg_temp.t1() + interval '1 day' + make_interval(hours => 2 * i))
  from generate_series(1, 3) i;
select is(pg_temp.err(pg_temp.book('+84902000009', pg_temp.t1() + interval '1 day 8 hours')), 'HOLD_LIMIT',
  'photographer pending-hold cap enforced (BR-06)');
select is((select count(*)::int from public.notifications_outbox where kind = 'hold_limit'), 1,
  'owner warned about hold limit');

-- ---------------------------------------------------------------- chuyển trạng thái (thợ A)
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((public.owner_set_booking_status(
    (select id from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r3')),
    'confirmed', 450000) ->> 'ok')::boolean, true, 'owner confirms deposit');
select is(pg_temp.err(public.owner_set_booking_status(
    (select id from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r3')),
    'confirmed', 450000)), 'INVALID_TRANSITION', 'cannot confirm twice');
select is(pg_temp.err(public.owner_set_booking_status(
    (select id from public.bookings where public_token = (select res ->> 'publicToken' from r where name = 'r3')),
    'cancelled')), 'VALIDATION', 'cancelling a paid booking requires a refund decision');
select is(pg_temp.err(public.owner_set_booking_status(gen_random_uuid(), 'confirmed')), 'NOT_FOUND',
  'unknown booking → NOT_FOUND');

-- ---------------------------------------------------------------- BR-12: đổi tài khoản nhận cọc
select is(pg_temp.err(public.owner_update_bank('970415', '9876543210', 'NGUYEN VAN A')), 'REAUTH_REQUIRED',
  'bank change without recent authentication is rejected');
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select is((public.owner_update_bank('970415', '9876543210', 'NGUYEN VAN A') ->> 'ok')::boolean, true,
  'bank change allowed right after OTP');
reset role;

select is((select count(*)::int from public.audit_log where action = 'bank_changed'
            and subject_owner_id = '00000000-0000-0000-0000-00000000000a'), 1, 'bank change audited');

-- ---------------------------------------------------------------- append-only
select throws_ok('delete from public.booking_events', '42501', 'APPEND_ONLY',
  'booking_events is append-only even for the table owner');

select * from finish();
rollback;
