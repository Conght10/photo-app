-- P4 backend gaps (migration 20261219000014; docs/28 §4.3, §4.6, §5.3; N6, P28-53).
-- customer_get_photographer_page / customer_get_slots_data: chỉ authenticated, cùng độ lộ ra như public_get_profile/busy,
-- daysOff tách khỏi busy; customer_list_bookings / customer_get_booking: claimedPaidAt, holdExpiresAt, mốc dời lịch.
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
-- ngày theo giờ Việt Nam
create function pg_temp.d(n integer) returns date language sql stable as $$
  select ((now() at time zone 'Asia/Ho_Chi_Minh')::date + n)
$$;
create function pg_temp.at_vn(n integer, hh text) returns timestamptz language sql stable as $$
  select (pg_temp.d(n)::text || ' ' || hh)::timestamp at time zone 'Asia/Ho_Chi_Minh'
$$;

create function pg_temp.nomatch(t text, pat text, descr text) returns text language sql as $$
  select ok(t !~ pat, descr)
$$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role, created_at) values
  (pg_temp.u(250001), 'owner@t25.local', 'authenticated', 'authenticated', now() - interval '90 days'),
  (pg_temp.u(250002), 'susp@t25.local', 'authenticated', 'authenticated', now() - interval '90 days'),
  (pg_temp.u(251001), 'c1@t25.local', 'authenticated', 'authenticated', now() - interval '60 days'),
  (pg_temp.u(251002), 'c2@t25.local', 'authenticated', 'authenticated', now() - interval '60 days');
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at, bank_bin, bank_account_no,
                             bank_account_name, hold_hours, min_notice_hours, buffer_min) values
  (pg_temp.u(250001), 'photographer-t25a', 'T25A', '+84900250001', 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A', 24, 12, 0);
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at, status) values
  (pg_temp.u(250002), 'photographer-t25b', 'T25B', '+84900250002', 'v1', now(), 'suspended');
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent) values
  (pg_temp.u(253001), pg_temp.u(250001), 'Chân dung', 1500000, 60, 30),
  (pg_temp.u(253002), pg_temp.u(250002), 'Gói B', 1000000, 60, 30);
-- rules mọi ngày TRỪ thứ của d(4) → d(4) là ngày nghỉ theo lịch
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select pg_temp.u(250001), w, '06:00', '22:00' from generate_series(0, 6) w
   where w <> extract(dow from pg_temp.d(4))::int;
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select pg_temp.u(250002), w, '06:00', '22:00' from generate_series(0, 6) w;
-- d(1): time_off phủ trọn khung 06:00–22:00 → ngày nghỉ; d(5): time_off chỉ một phần → KHÔNG nghỉ
insert into public.time_off (owner_id, starts_at, ends_at) values
  (pg_temp.u(250001), pg_temp.at_vn(1, '05:00'), pg_temp.at_vn(1, '23:00')),
  (pg_temp.u(250001), pg_temp.at_vn(5, '06:00'), pg_temp.at_vn(5, '12:00'));
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at) values
  (pg_temp.u(251001), 'Khách 1', '+84901250001', 'v1', now()),
  (pg_temp.u(251002), 'Khách 2', '+84901250002', 'v1', now());
insert into public.clients (id, owner_id, name, phone) values
  (pg_temp.u(254001), pg_temp.u(250001), 'KH1', '+84901250001');
-- d(2) 10:00: lịch xác nhận của người khác (busy, không phải ngày nghỉ)
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
                             status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at) values
  (pg_temp.u(250001), pg_temp.u(254001), 'KH1', '+84901250001', 'Gói', 1000000, 300000, pg_temp.at_vn(2, '10:00'),
   pg_temp.at_vn(2, '11:00'), 'confirmed', 'app', pg_temp.u(251002), now(), 'v1', now());
-- lịch của khách 1: đang chờ cọc, đã báo chuyển khoản, hold còn hạn; có sự kiện dời lịch
insert into public.bookings (id, owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
                             status, source, customer_id, privacy_ack_at, privacy_version, hold_expires_at, client_claimed_paid_at) values
  (pg_temp.u(255001), pg_temp.u(250001), pg_temp.u(254001), 'KH1', '+84901250001', 'Gói', 1000000, 300000, pg_temp.at_vn(3, '14:00'),
   pg_temp.at_vn(3, '15:00'), 'awaiting_deposit', 'app', pg_temp.u(251001), now(), 'v1', now() + interval '3 hours',
   now() - interval '10 minutes');
insert into public.booking_events (booking_id, owner_id, actor, event, data) values
  (pg_temp.u(255001), pg_temp.u(250001), 'owner', 'rescheduled',
   jsonb_build_object('from', pg_temp.at_vn(2, '16:00'), 'to', pg_temp.at_vn(3, '14:00'))),
  (pg_temp.u(255001), pg_temp.u(250001), 'owner', 'note_internal', '{"secret":"x"}'::jsonb);

-- ---------------------------------------------------------------- anon / chưa đăng nhập
set local role anon;
select throws_ok($$select public.customer_get_photographer_page('photographer-t25a')$$, '42501', null, 'anon cannot call customer_get_photographer_page');
select throws_ok($$select public.customer_get_slots_data('photographer-t25a', current_date, current_date)$$, '42501', null, 'anon cannot call customer_get_slots_data');
reset role;
-- authenticated nhưng không có JWT sub → ACCOUNT_REQUIRED
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select is(public.customer_get_photographer_page('photographer-t25a') ->> 'error', 'ACCOUNT_REQUIRED', 'no uid -> ACCOUNT_REQUIRED (page)');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(0)) ->> 'error', 'ACCOUNT_REQUIRED', 'no uid -> ACCOUNT_REQUIRED (slots)');
reset role;

-- ---------------------------------------------------------------- trang thợ
set local role authenticated;
select pg_temp.as_user(pg_temp.u(251001));
select is((select public.customer_get_photographer_page('photographer-t25a') ->> 'ok'), 'true', 'page ok for authenticated customer');
select is((select (public.customer_get_photographer_page('photographer-t25a') -> 'profile' ->> 'holdHours')::int), 24, 'page returns holdHours');
select is((select (public.customer_get_photographer_page('photographer-t25a') -> 'profile' ->> 'minNoticeHours')::int), 12, 'page returns minNoticeHours');
select is(public.customer_get_photographer_page('photographer-t25a') #>> '{packages,0,name}', 'Chân dung', 'page returns packages');
select pg_temp.nomatch(public.customer_get_photographer_page('photographer-t25a')::text,
              '(0123456789|NGUYEN VAN A|970436|\+84900250001|owner@t25\.local|bank|phone|email)',
              'N6: page has no bank/phone/email');
select is(public.customer_get_photographer_page('photographer-t25b') ->> 'error', 'NOT_FOUND', 'suspended photographer -> NOT_FOUND (page)');
select is(public.customer_get_photographer_page('no-such-slug') ->> 'error', 'NOT_FOUND', 'unknown slug -> NOT_FOUND');
select is(public.customer_get_photographer_page(repeat('x', 61)) ->> 'error', 'VALIDATION', 'slug too long -> VALIDATION');
reset role;
-- cùng độ lộ ra như public_get_profile (trừ hai khoá thêm)
select is(
  (public.customer_get_photographer_page('photographer-t25a') - 'ok') #- '{profile,holdHours}' #- '{profile,minNoticeHours}',
  public.public_get_profile('photographer-t25a') - 'ok',
  'page = public_get_profile + holdHours/minNoticeHours only');
select is(public.public_get_profile('photographer-t25a') ->> 'ok', 'true', 'baseline public_get_profile ok');
-- slug cũ → redirect giữ nguyên
insert into public.slug_history (owner_id, old_slug) values (pg_temp.u(250001), 'photographer-t25-old');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(251001));
select is(public.customer_get_photographer_page('photographer-t25-old') ->> 'redirectTo', 'photographer-t25a', 'old slug -> redirectTo');
reset role;

-- ---------------------------------------------------------------- slots data
set local role authenticated;
select pg_temp.as_user(pg_temp.u(251001));
select is((select public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) ->> 'ok'), 'true', 'slots ok');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) -> 'daysOff',
          to_jsonb(array[to_char(pg_temp.d(1), 'YYYY-MM-DD'), to_char(pg_temp.d(4), 'YYYY-MM-DD')]),
          'daysOff = full-day time_off + weekday without rules (partial time_off and busy days excluded)');
select is(jsonb_array_length(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) -> 'busy'), 2,
          'busy lists both occupying bookings (distinct from daysOff)');
select is(jsonb_array_length(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) -> 'timeOff'), 2, 'timeOff ranges present');
select is((public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) ->> 'holdHours')::int, 24, 'slots data has holdHours');
select is((public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) ->> 'minNoticeHours')::int, 12, 'slots data has minNoticeHours');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) #>> '{packages,0,durationMin}', '60', 'slots data has package duration');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7)) ->> 'timeZone', 'Asia/Ho_Chi_Minh', 'slots data has timeZone');
select pg_temp.nomatch(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(7))::text,
              '(0123456789|NGUYEN VAN A|970436|\+8490|@t25\.local|KH1|customer|owner_id)',
              'N6: slots data has no bank/phone/email/client name');
select is(public.customer_get_slots_data('photographer-t25b', pg_temp.d(0), pg_temp.d(7)) ->> 'error', 'NOT_FOUND', 'suspended photographer -> NOT_FOUND (slots)');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(3), pg_temp.d(2)) ->> 'error', 'VALIDATION', 'to < from -> VALIDATION');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(31)) ->> 'error', 'VALIDATION', 'range > 31 days -> VALIDATION');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(-10), pg_temp.d(-9)) ->> 'error', 'VALIDATION', 'past range -> VALIDATION');
reset role;

-- rate limit theo uid
insert into public.rate_limits (key, window_start, count) values
  ('cpage:' || pg_temp.u(251002), now(), 120), ('cslots:' || pg_temp.u(251002), now(), 120);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(251002));
select is(public.customer_get_photographer_page('photographer-t25a') ->> 'error', 'RATE_LIMITED', 'page rate limited per uid');
select is(public.customer_get_slots_data('photographer-t25a', pg_temp.d(0), pg_temp.d(1)) ->> 'error', 'RATE_LIMITED', 'slots rate limited per uid');
reset role;

-- ---------------------------------------------------------------- customer_list_bookings / customer_get_booking
set local role authenticated;
select pg_temp.as_user(pg_temp.u(251001));
select ok((select (i ->> 'claimedPaidAt') is not null from jsonb_array_elements(public.customer_list_bookings('upcoming') -> 'items') i
            where i ->> 'bookingId' = pg_temp.u(255001)::text), 'list: claimedPaidAt present');
select ok((select (i ->> 'holdExpiresAt')::timestamptz > now() from jsonb_array_elements(public.customer_list_bookings('upcoming') -> 'items') i
            where i ->> 'bookingId' = pg_temp.u(255001)::text), 'list: holdExpiresAt present while awaiting_deposit');
select ok((public.customer_get_booking(pg_temp.u(255001)) #>> '{booking,claimedPaidAt}') is not null, 'detail: claimedPaidAt present');
select is(public.customer_get_booking(pg_temp.u(255001)) #>> '{booking,history,0,event}', 'rescheduled', 'history has rescheduled');
select ok((public.customer_get_booking(pg_temp.u(255001)) #>> '{booking,history,0,fromStartsAt}')::timestamptz = pg_temp.at_vn(2, '16:00'),
          'rescheduled: fromStartsAt');
select ok((public.customer_get_booking(pg_temp.u(255001)) #>> '{booking,history,0,toStartsAt}')::timestamptz = pg_temp.at_vn(3, '14:00'),
          'rescheduled: toStartsAt');
select is(jsonb_array_length(public.customer_get_booking(pg_temp.u(255001)) #> '{booking,history}'), 1, 'internal events still hidden from history');
select pg_temp.nomatch(public.customer_get_booking(pg_temp.u(255001))::text, '(0123456789|NGUYEN VAN A|accountNo|bank)', 'detail: no bank account');
select pg_temp.nomatch(public.customer_list_bookings('upcoming')::text, '(0123456789|accountNo|bank|\+84900250001)', 'list: no bank/phone');
reset role;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(251002));
select is(public.customer_get_booking(pg_temp.u(255001)) ->> 'error', 'NOT_FOUND', 'other customer: NOT_FOUND on detail');
select is(jsonb_array_length(public.customer_list_bookings('upcoming') -> 'items'), 1, 'other customer list only has own booking');
select ok(not (public.customer_list_bookings('upcoming')::text like '%' || pg_temp.u(255001)::text || '%'), 'other customer list never shows foreign booking id');
reset role;

select * from finish();
rollback;
