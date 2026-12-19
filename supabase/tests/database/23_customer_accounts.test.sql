-- Bước E `customer_accounts` (docs/28 §6.4: P28-01..P28-06, P28-11..P28-18, P28-48, P28-53, P28-61, P28-14, P28-37 phần khách).
-- Lưu ý: migration K (bậc tin cậy) đã áp dụng cùng DB nên khách "mới" luôn vào chờ duyệt; các khách dưới đây được
-- giữ ở bậc `returning` với thợ A bằng một buổi `completed` trong quá khứ (ngoại lệ khách cũ của thợ, BR-75).
begin;
create extension if not exists pgtap with schema extensions;
select plan(123);

-- ---------------------------------------------------------------- fixtures (quyền postgres)
insert into auth.users (id, email, aud, role, created_at, is_anonymous) values
  ('00000000-0000-0000-0000-0000000023a1', 'a23@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023a2', 'b23@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023a3', 'd23@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023a4', 'e23@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023c1', 'c1@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023c2', 'c2@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023c3', 'c3@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023c4', 'c4@test.local', 'authenticated', 'authenticated', now(), false),
  ('00000000-0000-0000-0000-0000000023c5', 'c5@test.local', 'authenticated', 'authenticated', now() - interval '60 days', true),
  ('00000000-0000-0000-0000-0000000023c6', 'c6@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false),
  ('00000000-0000-0000-0000-0000000023c7', 'c7@test.local', 'authenticated', 'authenticated', now() - interval '60 days', false);
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at,
                             bank_bin, bank_account_no, bank_account_name) values
  ('00000000-0000-0000-0000-0000000023a1', 'photographer-t23a', 'T23A', '+84900230001', 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A'),
  ('00000000-0000-0000-0000-0000000023a2', 'photographer-t23b', 'T23B', null, 'v1', now(), '970436', '0123456780', 'NGUYEN VAN B'),
  ('00000000-0000-0000-0000-0000000023a3', 'photographer-t23d', 'T23D', null, 'v1', now(), null, null, null),
  ('00000000-0000-0000-0000-0000000023a4', 'photographer-t23e', 'T23E', null, 'v1', now(), null, null, null);
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent)
  select ('00000000-0000-0000-0000-0000000023b' || n)::uuid, ('00000000-0000-0000-0000-0000000023a' || n)::uuid,
         'Chân dung', 1500000, 60, 30 from generate_series(1, 4) n;
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select ('00000000-0000-0000-0000-0000000023a' || n)::uuid, d, '06:00', '22:00'
    from generate_series(1, 4) n, generate_series(0, 6) d;
-- Thợ A cũng là khách (vai trò kép, P28-05)
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at, status) values
  ('00000000-0000-0000-0000-0000000023a1', 'Thợ A khách', '+84900230001', 'v1', now(), 'active'),
  ('00000000-0000-0000-0000-0000000023c1', 'Khách Một', '+84901230001', 'v1', now(), 'active'),
  ('00000000-0000-0000-0000-0000000023c2', 'Khách Hai', '+84901230002', 'v1', now(), 'active'),
  ('00000000-0000-0000-0000-0000000023c4', 'Khách Mới Tinh', '+84901230004', 'v1', now(), 'active'),
  ('00000000-0000-0000-0000-0000000023c6', 'Khách Bị Khoá', '+84901230006', 'v1', now(), 'suspended'),
  ('00000000-0000-0000-0000-0000000023c7', 'Khách Chưa SĐT', null, 'v1', now(), 'active');

create function pg_temp.at_vn(days integer, hours integer) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + make_interval(days => days, hours => hours))
         at time zone 'Asia/Ho_Chi_Minh'
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
-- Lịch quá khứ cho fixture (quyền postgres)
create function pg_temp.past_booking(p_owner uuid, p_cust uuid, p_phone text, p_status text, p_days_ago integer)
returns uuid language plpgsql as $$
declare
  v_client uuid;
  v_id uuid;
begin
  insert into public.clients (owner_id, name, phone) values (p_owner, 'KH', p_phone)
  on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at, completed_at)
  values (p_owner, v_client, 'KH', p_phone, 'Gói cũ', 1000000, 300000,
    now() - make_interval(days => p_days_ago), now() - make_interval(days => p_days_ago) + interval '1 hour',
    p_status, 'app', p_cust, now(), 'v1',
    case when p_status in ('completed', 'confirmed') then now() - make_interval(days => p_days_ago + 1) end,
    case when p_status = 'completed' then now() - make_interval(days => p_days_ago) end)
  returning id into v_id;
  return v_id;
end $$;
-- Khách cũ của thợ A (bậc returning với A)
select pg_temp.past_booking('00000000-0000-0000-0000-0000000023a1', '00000000-0000-0000-0000-0000000023c1', '+84901230001', 'completed', 40);
select pg_temp.past_booking('00000000-0000-0000-0000-0000000023a1', '00000000-0000-0000-0000-0000000023c2', '+84901230002', 'completed', 40);
select pg_temp.past_booking('00000000-0000-0000-0000-0000000023a1', '00000000-0000-0000-0000-0000000023c7', '+84901230007', 'completed', 40);
select pg_temp.past_booking('00000000-0000-0000-0000-0000000023a1', '00000000-0000-0000-0000-0000000023c6', '+84901230006', 'completed', 40);

create temp table r (name text primary key, res jsonb);
grant all on r to authenticated;

-- ---------------------------------------------------------------- P28-01/02: đặc quyền
set local role anon;
select throws_ok('select * from public.customer_profiles', '42501', null, 'P28-01 anon cannot read customer_profiles');
select throws_ok('select * from public.blocked_customers', '42501', null, 'P28-01 anon cannot read blocked_customers');
select throws_ok($$select public.customer_get_me()$$, '42501', null, 'P28-01 anon cannot call customer_get_me');
select throws_ok($$select public.owner_block_customer(gen_random_uuid())$$, '42501', null, 'P28-01 anon cannot call owner_block_customer');
reset role;
select is((select bool_or(has_function_privilege(r, f, 'execute')) from unnest(array['anon', 'authenticated', 'service_role']) r,
           unnest(array['public.internal_create_booking(text,uuid,timestamptz,jsonb,text,text,text,text,uuid,uuid,text)',
                        'public.internal_claim_paid(uuid,text)', 'public.internal_require_customer()',
                        'public.internal_phone_hash(text)', 'public.internal_enqueue_customer_notification(uuid,text,text,jsonb)',
                        'public.is_public_source(text)']) f), false,
  'P28-02 internal_* helpers executable by no API role');
select is(has_function_privilege('authenticated', 'public.customer_create_booking(text,uuid,timestamptz,jsonb,text,text,text,uuid,text)', 'execute'),
  true, 'authenticated can call customer_create_booking');
select is(has_function_privilege('authenticated', 'public.public_create_booking(text,uuid,timestamptz,jsonb,text,text,text)', 'execute'),
  false, 'P28-02 authenticated cannot call public_create_booking');
select is((select relrowsecurity from pg_class where oid = 'public.customer_profiles'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.blocked_customers'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.app_secrets'::regclass), true,
  'RLS enabled on customer_profiles, blocked_customers, app_secrets');

-- ---------------------------------------------------------------- P28-03/04: hồ sơ khách, vai trò
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is((select count(*)::int from public.customer_profiles), 1, 'P28-03 customer sees only own profile');
select throws_ok($$select status_reason from public.customer_profiles$$, '42501', null, 'status_reason not readable');
select throws_ok($$update public.customer_profiles set status = 'suspended'$$, '42501', null, 'P28-03 cannot update status');
select throws_ok($$update public.customer_profiles set deleted_at = now()$$, '42501', null, 'P28-03 cannot update deleted_at');
select lives_ok($$update public.customer_profiles set display_name = 'Tên Mới'$$, 'customer can update display_name');
select throws_ok($$update public.customer_profiles set phone = '0901'$$, '23514', null, 'phone format enforced');
select is((select count(*)::int from public.bookings), 0, 'P28-06 customer cannot read bookings directly');
select is((select count(*)::int from public.payments) + (select count(*)::int from public.clients)
          + (select count(*)::int from public.booking_events), 0, 'P28-06 customer cannot read payments/clients/events');
select is(pg_temp.err(public.owner_set_booking_status(gen_random_uuid(), 'confirmed')), 'NOT_FOUND',
  'P28-04 customer without profiles gets NOT_FOUND on owner_*');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c3');
select is(pg_temp.err(public.customer_get_me()), 'ACCOUNT_REQUIRED', 'P28-04 user without customer profile -> ACCOUNT_REQUIRED');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c5');
select is(pg_temp.err(public.customer_ensure_profile('Ẩn danh', null, 'v1')), 'ACCOUNT_REQUIRED',
  'P28-04 anonymous session rejected');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c3');
insert into r values ('ens', public.customer_ensure_profile('  Khách Ba  ', '+84901230003', 'v1', 'devhash1'));
select is((select res ->> 'displayName' from r where name = 'ens'), 'Khách Ba', 'ensure_profile creates trimmed profile');
select is((select (res ->> 'isOwner')::boolean from r where name = 'ens'), false, 'isOwner false for plain customer');
select is((public.customer_ensure_profile('Tên khác', null, 'v1') ->> 'displayName'), 'Khách Ba',
  'ensure_profile idempotent: does not overwrite name');
select is(pg_temp.err(public.customer_ensure_profile('X', 'abc', 'v1')), 'VALIDATION', 'ensure_profile rejects bad phone');
select is((public.customer_get_me() ->> 'ok')::boolean, true, 'customer_get_me works after ensure');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is((public.customer_get_me() ->> 'isOwner')::boolean, true, 'dual role: isOwner true for photographer');
select is(pg_temp.err(public.customer_ensure_profile('Y', null, 'v1')) is null, true, 'photographer can enter customer mode');
reset role;
select is((select count(*)::int from public.audit_log where action = 'customer_created'
            and subject_user_id = '00000000-0000-0000-0000-0000000023c3'), 1, 'customer_created audited once');

-- ---------------------------------------------------------------- P28-11: customer_create_booking
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
insert into r values ('b1', public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1',
  pg_temp.at_vn(3, 10), '{}', 'Hồ Gươm', 'ghi chú', 'v1', 'aaaaaaaa-0000-0000-0000-000000000001', 'saved'));
select is((select res ->> 'ok' from r where name = 'b1'), 'true', 'P28-11 customer books');
select is((select res ->> 'status' from r where name = 'b1'), 'awaiting_deposit', 'returning customer -> awaiting_deposit');
select is((select count(*)::int from r, jsonb_object_keys(res) k where name = 'b1' and k in ('publicToken', 'depositCode', 'payment')),
  0, 'response has no publicToken/depositCode/payment');
select ok((select res ? 'serverNow' and res ? 'holdExpiresAt' from r where name = 'b1'), 'response has serverNow and holdExpiresAt');
reset role;
select is((select source || ':' || (customer_id = '00000000-0000-0000-0000-0000000023c1')::text || ':' || deposit_vnd::text
            || ':' || source_detail || ':' || client_phone
            from public.bookings where id = ((select res ->> 'bookingId' from r where name = 'b1'))::uuid),
  'app:true:450000:saved:+84901230001', 'P28-11 source=app, customer_id, deposit computed on server (BR-01), phone from profile (D17)');
select is((select count(*)::int from public.booking_events where booking_id = ((select res ->> 'bookingId' from r where name = 'b1'))::uuid
            and actor = 'client' and event = 'created' and data ->> 'via' = 'app'), 1, 'created event actor=client via=app');
select is((select payload ->> 'source' from public.notifications_outbox
            where kind = 'booking_created' and user_id = '00000000-0000-0000-0000-0000000023a1' and audience = 'owner'
              and (payload ->> 'bookingId')::uuid = ((select res ->> 'bookingId' from r where name = 'b1'))::uuid), 'app',
  'owner notified with payload.source=app');
select is((select count(*)::int from public.notifications_outbox
            where kind = 'booking_held' and audience = 'customer' and user_id = '00000000-0000-0000-0000-0000000023c1'), 1,
  'customer outbox booking_held (audience=customer)');
select is((select count(*)::int from public.notifications_outbox where kind = 'booking_held'
            and payload::text ~* '(\+84|0901|Hồ Gươm|ghi chú)'), 0, 'customer outbox payload has no PII');

set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
-- chống gửi lặp
select is((public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(3, 14), '{}', null, null, 'v1',
  'aaaaaaaa-0000-0000-0000-000000000001') ->> 'bookingId')::uuid, (select (res ->> 'bookingId')::uuid from r where name = 'b1'),
  'P28-12 same client_request_id returns the same booking');
-- D7a: 1 lịch chờ cọc / thợ (theo tài khoản), kèm existingBookingId
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(4, 10), '{}', null, null, 'v1')),
  'HOLD_LIMIT', 'P28-12 second hold with same photographer rejected');
select is(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(4, 10), '{}', null, null, 'v1') ->> 'scope',
  'per_owner', 'HOLD_LIMIT scope per_owner');
select is(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(4, 10), '{}', null, null, 'v1') ->> 'existingBookingId',
  (select res ->> 'bookingId' from r where name = 'b1'), 'existingBookingId points at own pending hold');
-- đổi SĐT qua p_contact vẫn bị chặn (theo customer_id)
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(4, 10),
  '{"phone":"+84909990001"}', null, null, 'v1')), 'HOLD_LIMIT', 'P28-12 changing phone does not dodge per-owner limit');
-- BR-03 trùng giờ (khách khác)
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c2');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(3, 10), '{}', null, null, 'v1')),
  'SLOT_TAKEN', 'P28-11 overlapping slot -> SLOT_TAKEN (BR-03)');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', now() + interval '1 hour', '{}', null, null, 'v1')),
  'TOO_SOON', 'P28-11 BR-04 applies to app customers');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(3, 10), '{}', null, null, 'v1', null, 'bogus')),
  'VALIDATION', 'unknown p_entry rejected');
-- khách bậc returning với A đặt giờ khác: được; tiền tính server dù client gửi gì
select is((public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(5, 10), '{"price":1}', null, null, 'v1') ->> 'ok')::boolean,
  true, 'second customer books another slot');

-- D7b: 3 lịch chờ cọc toàn app
reset role;
insert into public.clients (owner_id, name, phone)
  select ('00000000-0000-0000-0000-0000000023a' || n)::uuid, 'KH2', '+84901230002' from generate_series(2, 4) n;
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
  status, source, customer_id, hold_expires_at, privacy_ack_at, privacy_version)
  select c.owner_id, c.id, 'KH2', '+84901230002', 'Gói', 1000000, 300000, pg_temp.at_vn(6 + n, 10), pg_temp.at_vn(6 + n, 11),
         'awaiting_deposit', 'app', '00000000-0000-0000-0000-0000000023c2', now() + interval '3 hours', now(), 'v1'
    from public.clients c, generate_series(2, 2) n where c.phone = '+84901230002' and c.owner_id::text like '%23a2';
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
  status, source, customer_id, hold_expires_at, privacy_ack_at, privacy_version)
  select c.owner_id, c.id, 'KH2', '+84901230002', 'Gói', 1000000, 300000, pg_temp.at_vn(9, 10), pg_temp.at_vn(9, 11),
         'awaiting_deposit', 'app', '00000000-0000-0000-0000-0000000023c2', now() + interval '3 hours', now(), 'v1'
    from public.clients c where c.phone = '+84901230002' and c.owner_id::text like '%23a3';
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
  status, source, customer_id, hold_expires_at, privacy_ack_at, privacy_version)
  select c.owner_id, c.id, 'KH2', '+84901230002', 'Gói', 1000000, 300000, pg_temp.at_vn(10, 10), pg_temp.at_vn(10, 11),
         'awaiting_deposit', 'app', '00000000-0000-0000-0000-0000000023c2', now() + interval '3 hours', now(), 'v1'
    from public.clients c where c.phone = '+84901230002' and c.owner_id::text like '%23a4';
-- c2 đã có lịch với A ở bước trước (awaiting_deposit) → 4 lịch; xoá lịch với A để còn đúng 3 ở thợ khác rồi thử đặt A
update public.bookings set status = 'cancelled' where owner_id = '00000000-0000-0000-0000-0000000023a1'
  and customer_id = '00000000-0000-0000-0000-0000000023c2' and status = 'awaiting_deposit';
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c2');
select is(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(12, 10), '{}', null, null, 'v1') ->> 'scope',
  'per_account', 'P28-12 D7b: 3 pending holds across the app -> HOLD_LIMIT per_account');

-- tài khoản mới < 10 phút, khoá, tự đặt, thiếu SĐT
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c4');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{}', null, null, 'v1')),
  'RATE_LIMITED', 'P28-12 account < 10 minutes cannot hold');
select ok((public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{}', null, null, 'v1') ->> 'retryAfterSec')::int > 0,
  'RATE_LIMITED carries retryAfterSec');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c6');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{}', null, null, 'v1')),
  'FORBIDDEN', 'P28-12 suspended customer -> FORBIDDEN');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{}', null, null, 'v1')),
  'FORBIDDEN', 'P28-12 booking own photographer page -> FORBIDDEN');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c7');
select is(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{}', null, null, 'v1') ->> 'detail',
  'PHONE_REQUIRED', 'P28-61 no phone anywhere -> VALIDATION detail PHONE_REQUIRED');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{"phone":"+14155550123"}', null, null, 'v1')),
  'VALIDATION', 'P28-61 non-Vietnamese mobile rejected');
select is((public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(13, 10), '{"phone":"+84901230007"}', null, null, 'v1') ->> 'ok')::boolean,
  true, 'P28-61 valid VN phone in p_contact succeeds');
reset role;
select is((select count(*)::int from public.bookings where customer_id = '00000000-0000-0000-0000-0000000023c7' and status <> 'completed'), 1,
  'P28-61 failed attempts created no booking');

-- ---------------------------------------------------------------- P28-15/16/17/18: payment, chi tiết, claim
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
insert into r values ('pay', public.customer_get_booking_payment((select (res ->> 'bookingId')::uuid from r where name = 'b1')));
select is((select res -> 'payment' ->> 'accountNo' from r where name = 'pay'), '0123456789', 'P28-15 payment returns account for own awaiting booking');
select ok((select res ->> 'depositCode' ~ '^SB' and (res ->> 'depositVnd')::bigint = 450000 from r where name = 'pay'), 'payment has depositCode and amount');
select is((select public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1'))::text like '%0123456789%'), false,
  'P28-15 customer_get_booking never contains the account number');
select is((public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1')) -> 'booking' -> 'photographer' ->> 'phone'), '+84900230001',
  'P28-16 photographer phone visible while awaiting_deposit');
select is((public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1')) -> 'booking' ->> 'depositCode') ~ '^SB', true,
  'P28-53 depositCode present while awaiting_deposit');
select is((public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1')) -> 'booking' ->> 'remainingVnd'), '1050000',
  'P28-53 remainingVnd = total - deposit');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c2');
select is(pg_temp.err(public.customer_get_booking_payment((select (res ->> 'bookingId')::uuid from r where name = 'b1'))), 'NOT_FOUND',
  'P28-15 other customer cannot get payment');
select is(pg_temp.err(public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1'))), 'NOT_FOUND', 'P28-18 other customer gets NOT_FOUND');
select is(pg_temp.err(public.customer_claim_paid((select (res ->> 'bookingId')::uuid from r where name = 'b1'))), 'NOT_FOUND', 'other customer cannot claim');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
insert into r values ('claim1', public.customer_claim_paid((select (res ->> 'bookingId')::uuid from r where name = 'b1')));
insert into r values ('claim2', public.customer_claim_paid((select (res ->> 'bookingId')::uuid from r where name = 'b1')));
select is((select res ->> 'holdExpiresAt' from r where name = 'claim1'), (select res ->> 'holdExpiresAt' from r where name = 'claim2'),
  'P28-17 claim is idempotent: hold extended once (BR-08)');
select is((public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1')) -> 'booking' ->> 'clientClaimedPaid'), 'true', 'clientClaimedPaid true');
reset role;
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'b1')), 'awaiting_deposit',
  'P28-17 claim does not change status');
select is((select count(*)::int from public.booking_events where booking_id = (select (res ->> 'bookingId')::uuid from r where name = 'b1')
            and event = 'claimed_paid' and actor = 'client' and data ->> 'via' = 'app'), 1, 'P28-17 claimed_paid event actor=client via=app, once');
select is((select count(*)::int from public.notifications_outbox where kind = 'claimed_paid'
            and (payload ->> 'bookingId')::uuid = (select (res ->> 'bookingId')::uuid from r where name = 'b1')), 1, 'owner claimed_paid push deduped');

-- ---------------------------------------------------------------- P28-14: is_public_source, hết hạn, thợ đổi trạng thái
update public.bookings set hold_expires_at = now() - interval '1 minute'
 where id = (select (res ->> 'bookingId')::uuid from r where name = 'b1');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is(public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1')) -> 'booking' ->> 'status', 'expired',
  'P28-14 expired hold shown as expired (BR-07)');
select is(pg_temp.err(public.customer_get_booking_payment((select (res ->> 'bookingId')::uuid from r where name = 'b1'))), 'INVALID_TRANSITION',
  'P28-15 payment of expired hold -> INVALID_TRANSITION');
select is(pg_temp.err(public.customer_claim_paid((select (res ->> 'bookingId')::uuid from r where name = 'b1'))), 'INVALID_TRANSITION',
  'claim after expiry -> INVALID_TRANSITION');
reset role;
select is(public.system_expire_holds(), 1, 'P28-14 system_expire_holds expires the app hold');
select is((select count(*)::int from public.notifications_outbox where kind = 'hold_expired' and audience = 'customer'
            and user_id = '00000000-0000-0000-0000-0000000023c1'), 1, 'P28-38 customer notified of hold_expired');

-- BR-07: lazy-expiry khi thợ bấm trước cron
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
  status, source, customer_id, hold_expires_at, privacy_ack_at, privacy_version)
  select c.owner_id, c.id, 'KH', '+84901230001', 'Gói', 1000000, 300000, pg_temp.at_vn(20, 10), pg_temp.at_vn(20, 11),
         'awaiting_deposit', 'app', '00000000-0000-0000-0000-0000000023c1', now() - interval '1 minute', now(), 'v1'
    from public.clients c where c.owner_id = '00000000-0000-0000-0000-0000000023a1' and c.phone = '+84901230001';
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is(pg_temp.err(public.owner_set_booking_status((select id from public.bookings where starts_at = pg_temp.at_vn(20, 10)
   and owner_id = '00000000-0000-0000-0000-0000000023a1'), 'confirmed')), 'INVALID_TRANSITION',
  'P28-14 owner cannot confirm a lapsed app hold (BR-07)');
reset role;

-- ---------------------------------------------------------------- thợ xác nhận / huỷ / dời → tin cho khách; confirmed_at
-- lịch mới cho c1 với A
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
insert into r values ('b2', public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(30, 10), '{}', null, null, 'v1'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is((public.owner_reschedule_booking((select (res ->> 'bookingId')::uuid from r where name = 'b2'), pg_temp.at_vn(31, 10)) ->> 'ok')::boolean, true,
  'owner reschedules app booking');
select is((public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'b2'), 'confirmed') ->> 'ok')::boolean, true, 'owner confirms');
reset role;
select is((select confirmed_at is not null from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'b2')), true,
  '§2.4 confirmed_at set when owner confirms');
select is((select count(*)::int from public.notifications_outbox where audience = 'customer' and user_id = '00000000-0000-0000-0000-0000000023c1'
            and kind in ('booking_rescheduled', 'deposit_confirmed')), 2, 'P28-38 customer notified of reschedule + confirmation');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is((public.owner_set_booking_status((select (res ->> 'bookingId')::uuid from r where name = 'b2'), 'cancelled', null, 0, 'bận') ->> 'ok')::boolean, true,
  'owner cancels confirmed booking');
reset role;
select is((select confirmed_at is not null from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'b2')), true,
  '§2.4 confirmed_at kept after cancellation');
select is((select count(*)::int from public.notifications_outbox where audience = 'customer' and kind = 'booking_cancelled'
            and user_id = '00000000-0000-0000-0000-0000000023c1'), 1, 'P28-38 customer notified of cancellation');
select is((select count(*)::int from public.notifications_outbox where audience = 'customer'
            and (payload::text ~* 'phone|location|note|\+84')), 0, 'P28-38 no PII keys in any customer outbox payload');
select is((select count(*)::int from public.notifications_outbox where audience = 'customer' and kind <> 'booking_held'
            and user_id not in (select customer_id from public.bookings where customer_id is not null)), 0,
  'P28-38 customer outbox only for bookings with customer_id (no web/manual)');

-- X13 + BR-14: liên hệ thợ sau khi huỷ
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is((public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b2')) -> 'booking' -> 'photographer' ->> 'phone'), '+84900230001',
  'P28-53 X13: cancelled after confirmation keeps phone (30 days)');
select is(public.customer_get_booking((select (res ->> 'bookingId')::uuid from r where name = 'b1')) -> 'booking' -> 'photographer' ->> 'phone', '+84900230001',
  'P28-53 X13: expired after claimed_paid keeps phone');
reset role;
-- booking huỷ chưa từng claimed/confirmed → ẩn SĐT; lịch quá 30 ngày → chỉ tóm tắt (BR-14)
insert into r values ('nc', jsonb_build_object('id', pg_temp.past_booking('00000000-0000-0000-0000-0000000023a1',
  '00000000-0000-0000-0000-0000000023c1', '+84901230001', 'cancelled', 2)));
insert into r values ('old', jsonb_build_object('id', pg_temp.past_booking('00000000-0000-0000-0000-0000000023a1',
  '00000000-0000-0000-0000-0000000023c1', '+84901230001', 'confirmed', 45)));
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is((public.customer_get_booking((select (res ->> 'id')::uuid from r where name = 'nc')) -> 'booking' -> 'photographer') ? 'phone', false,
  'P28-16 cancelled and never claimed/confirmed: phone hidden');
select is((public.customer_get_booking((select (res ->> 'id')::uuid from r where name = 'old')) ->> 'summaryOnly')::boolean, true,
  'P28-16 BR-14: older than 30 days -> summary only');
select is((public.customer_get_booking((select (res ->> 'id')::uuid from r where name = 'old')) -> 'booking') ? 'location', false, 'summary has no details');

-- danh sách (P28-05): chỉ booking của chính khách; thợ-kiêm-khách không thấy lịch thợ của mình
select is((select count(*)::int from jsonb_array_elements(public.customer_list_bookings('upcoming') -> 'items') i
            where i ->> 'status' in ('awaiting_deposit', 'pending_confirmation', 'confirmed')), 0,
  'list upcoming for c1 has no live bookings (future lapsed/cancelled ones are listed with their effective status)');
select is((select count(*)::int from jsonb_array_elements(public.customer_list_bookings('past') -> 'items')), 3,
  'list past returns own past bookings only (completed, cancelled, old confirmed)');
select is(pg_temp.err(public.customer_list_bookings('later')), 'VALIDATION', 'list rejects bad scope');
select is(jsonb_array_length(public.customer_list_bookings('past', null, 2) -> 'items'), 2, 'limit honoured');
select is((public.customer_list_bookings('past', null, 2) -> 'nextCursor') is not null, true, 'nextCursor present when more rows');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is(jsonb_array_length(public.customer_list_bookings('upcoming') -> 'items') + jsonb_array_length(public.customer_list_bookings('past') -> 'items'), 0,
  'P28-05 photographer-as-customer sees none of the bookings they own');
select is((select count(*)::int from public.bookings where owner_id = '00000000-0000-0000-0000-0000000023a1') > 5, true,
  'P28-05 photographer still reads own bookings via RLS');
reset role;

-- ---------------------------------------------------------------- P28-48: chặn khách (BR-65)
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
insert into r values ('blk', public.owner_block_customer((select (res ->> 'bookingId')::uuid from r where name = 'b2')));
select is((select res ->> 'ok' from r where name = 'blk'), 'true', 'P28-48 owner blocks customer from a booking');
select is((public.owner_block_customer((select (res ->> 'bookingId')::uuid from r where name = 'b2')) ->> 'blockId'), (select res ->> 'blockId' from r where name = 'blk'),
  'owner_block_customer idempotent');
select is((select count(*)::int from public.blocked_customers), 1, 'owner sees own block row (id only)');
select throws_ok($$select phone_hash from public.blocked_customers$$, '42501', null, 'P28-48 phone_hash not readable by owner');
select throws_ok($$select customer_id from public.blocked_customers$$, '42501', null, 'P28-48 customer_id not readable by owner');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a2');
select is(pg_temp.err(public.owner_unblock_customer((select (res ->> 'blockId')::uuid from r where name = 'blk'))), 'NOT_FOUND', 'other owner cannot unblock');
select is((select count(*)::int from public.blocked_customers), 0, 'other owner cannot see the block');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is((select count(*)::int from public.blocked_customers), 0, 'P28-48 customer cannot read blocked_customers');
select is(pg_temp.err(public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(40, 10), '{}', null, null, 'v1')),
  'NOT_FOUND', 'P28-48 blocked customer gets NOT_FOUND (does not reveal the block)');
select is((public.customer_create_booking('photographer-t23b', '00000000-0000-0000-0000-0000000023b2', pg_temp.at_vn(40, 10), '{}', null, null, 'v1') ->> 'ok')::boolean, true,
  'P28-48 block does not affect other photographers');
reset role;
select is(pg_temp.err(public.public_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(41, 10),
  '{"name":"Khác tên","phone":"+84901230001"}', null, null, 'privacy-v1')), 'NOT_FOUND', 'P28-48 block applies to web booking by phone hash');
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'b2')), 'cancelled',
  'P28-48 existing booking unchanged by block');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is((public.owner_unblock_customer((select (res ->> 'blockId')::uuid from r where name = 'blk')) ->> 'ok')::boolean, true, 'owner unblocks');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
insert into r values ('b3', public.customer_create_booking('photographer-t23a', '00000000-0000-0000-0000-0000000023b1', pg_temp.at_vn(42, 10), '{}', null, null, 'v1'));
select is((select res ->> 'ok' from r where name = 'b3'), 'true', 'after unblock the customer can book again');

-- owner_cancel_pending_bulk huỷ cả lịch app (P28-14) và báo khách
select pg_temp.as_user('00000000-0000-0000-0000-0000000023a1');
select is((public.owner_cancel_pending_bulk(now() - interval '1 day') ->> 'cancelled')::int >= 1, true, 'P28-14 bulk cancel includes app bookings');
reset role;
select is((select status from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'b3')), 'cancelled', 'app booking cancelled by bulk');
select is((select count(*)::int from public.notifications_outbox where kind = 'booking_cancelled' and audience = 'customer'
            and dedupe_key = 'booking_cancelled:' || (select res ->> 'bookingId' from r where name = 'b3')), 1, 'bulk cancel notifies the customer');

-- ---------------------------------------------------------------- thiết bị (§2.15, P28-37)
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is((public.customer_register_device('ExponentPushToken[t23tokenaaaaaa]', 'android') ->> 'ok')::boolean, true, 'customer registers device');
select is(pg_temp.err(public.customer_register_device('not-a-token', 'android')), 'VALIDATION', 'P28-37 token regex enforced');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c3');
select is(pg_temp.err(public.customer_register_device('ExponentPushToken[t23tokenbbbbbb]', 'ios') ) is null, true, 'another customer registers');
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c2');
select is((public.customer_unregister_device('ExponentPushToken[t23tokenaaaaaa]') ->> 'ok')::boolean, true, 'unregister of foreign token is a silent no-op');
reset role;
select is((select count(*)::int from public.device_tokens where expo_token = 'ExponentPushToken[t23tokenaaaaaa]'), 1, 'foreign token not removed');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000023c1');
select is((public.customer_unregister_device('ExponentPushToken[t23tokenaaaaaa]') ->> 'ok')::boolean, true, 'owner of token unregisters it');
reset role;
select is((select count(*)::int from public.device_tokens where expo_token = 'ExponentPushToken[t23tokenaaaaaa]'), 0, 'own token removed');
update public.customer_profiles set notify_shoot_reminders = false where id = '00000000-0000-0000-0000-0000000023c2';
select is(public.internal_notification_opted_out('00000000-0000-0000-0000-0000000023c2', 'shoot_reminder'), true,
  'P28-37 customer opt-out of shoot_reminder honoured');

-- ---------------------------------------------------------------- P28-13: public_create_booking giữ dạng trả về
select is((select array_agg(k order by k) from jsonb_object_keys(public.public_create_booking('photographer-t23b', '00000000-0000-0000-0000-0000000023b2',
  pg_temp.at_vn(50, 10), '{"name":"Web","phone":"+84909990009"}', null, null, 'privacy-v1')) k), array['ok', 'publicToken', 'status'],
  'P28-13 public_create_booking still returns exactly ok/publicToken/status');
select is((select source from public.bookings where client_phone = '+84909990009'), 'public', 'web booking keeps source=public');
select is((select trust_level_at_booking is null and customer_id is null from public.bookings where client_phone = '+84909990009'), true,
  'web booking has no customer_id / trust level (BR-79)');

select * from finish();
rollback;
