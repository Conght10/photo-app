-- P6c backend: admin_list_* bắt buộc p_actor (P28-35); lịch chờ duyệt quá hạn hiển thị/không chiếm giờ ngay (BR-80..82, BR-81);
-- RPC công khai trả holdHours/minNoticeHours/daysOff (docs/28 §4.6).
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.at_local(p_day integer, p_time text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Asia/Ho_Chi_Minh')::date + p_day)::timestamp + p_time::time) at time zone 'Asia/Ho_Chi_Minh'
$$;
-- Lịch của khách tại now + p_h giờ (1 giờ). Chờ duyệt: p_appr = hạn duyệt (quá hạn nếu <= now).
create function pg_temp.bk(p_owner uuid, p_cust uuid, p_phone text, p_status text, p_h integer, p_appr timestamptz default null,
                           p_src text default 'app') returns uuid
language plpgsql as $$
declare
  v_client uuid;
  v_id uuid;
begin
  insert into public.clients (owner_id, name, phone) values (p_owner, 'KH ' || p_phone, p_phone) on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, approval_expires_at)
  values (p_owner, v_client, 'KH ' || p_phone, p_phone, 'Gói', 1000000, 300000,
    now() + make_interval(hours => p_h), now() + make_interval(hours => p_h + 1), p_status, p_src, p_cust, now(), 'v1', p_appr)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role, created_at)
  select pg_temp.u(370000 + n), 'o' || n || '@t37.local', 'authenticated', 'authenticated', now() - interval '90 days' from generate_series(1, 2) n;
insert into auth.users (id, email, aud, role, created_at) values
  (pg_temp.u(370011), 'c11@t37.local', 'authenticated', 'authenticated', now() - interval '90 days'),
  (pg_temp.u(370007), 'op7@t37.local', 'authenticated', 'authenticated', now()),
  (pg_temp.u(370008), 'op8@t37.local', 'authenticated', 'authenticated', now());
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at, hold_hours, min_notice_hours) values
  (pg_temp.u(370001), 'photographer-t37a', 'T37A', 'v1', now(), 24, 48),
  (pg_temp.u(370002), 'photographer-t37b', 'T37B', 'v1', now(), 6, 24);
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at)
  values (pg_temp.u(370011), 'Khách 11', '+84903700011', 'v1', now());
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select pg_temp.u(370001), d, '06:00', '22:00' from generate_series(0, 6) d;
insert into public.operators (user_id, role) values (pg_temp.u(370007), 'moderator'), (pg_temp.u(370008), 'moderator');
update public.operators set revoked_at = now() where user_id = pg_temp.u(370008);

-- ---------------------------------------------------------------- 1. admin_list_* bắt buộc p_actor
select is((select pronargdefaults::int from pg_proc where oid = 'public.admin_list_reports(text, text, text, integer, integer, uuid)'::regprocedure),
  0, 'admin_list_reports: không còn tham số mặc định');
select is((select pronargdefaults::int from pg_proc where oid = 'public.admin_list_verifications(text, text, integer, integer, uuid)'::regprocedure),
  0, 'admin_list_verifications: không còn tham số mặc định');
select throws_ok($$select public.admin_list_reports(null, 'open', null, 0, 20)$$, '42883', null, 'admin_list_reports thiếu p_actor (gọi 5 tham số) → không có hàm');
select throws_ok($$select public.admin_list_verifications('pending', null, 0, 20)$$, '42883', null, 'admin_list_verifications thiếu p_actor (gọi 4 tham số) → không có hàm');
select throws_ok($$select public.admin_list_reports(null, 'open', null, 0, 20, null)$$, '42501', null, 'admin_list_reports p_actor null → từ chối');
select throws_ok($$select public.admin_list_verifications('pending', null, 0, 20, null)$$, '42501', null, 'admin_list_verifications p_actor null → từ chối');
select throws_ok($$select public.admin_list_reports(null, 'open', null, 0, 20, '00000000-0000-0000-0000-000000370008')$$, '42501', null, 'admin_list_reports operator đã thu hồi → từ chối');
select is(public.admin_list_reports(null, 'open', null, 0, 20, pg_temp.u(370007)) ->> 'ok', 'true', 'admin_list_reports với operator hợp lệ → ok');
select is(public.admin_list_verifications('pending', null, 0, 20, pg_temp.u(370007)) ->> 'ok', 'true', 'admin_list_verifications với operator hợp lệ → ok');
select ok(has_function_privilege('service_role', 'public.admin_list_reports(text, text, text, integer, integer, uuid)', 'execute')
      and has_function_privilege('service_role', 'public.admin_list_verifications(text, text, integer, integer, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_list_reports(text, text, text, integer, integer, uuid)', 'execute')
      and not has_function_privilege('anon', 'public.admin_list_verifications(text, text, integer, integer, uuid)', 'execute'), 'admin_list_*: chỉ service_role');
select ok(not has_function_privilege('authenticated', 'public.internal_effective_status(text, text, timestamptz, timestamptz)', 'execute')
      and not has_function_privilege('anon', 'public.internal_effective_status(text, text, timestamptz, timestamptz)', 'execute'), 'internal_effective_status 4 tham số: không mở cho API role');

-- ---------------------------------------------------------------- 2. khách đọc: chờ duyệt quá hạn = expired ngay (BR-81)
create temp table ids (name text primary key, id uuid);
insert into ids values
  ('overdue', pg_temp.bk(pg_temp.u(370001), pg_temp.u(370011), '+84903700021', 'pending_confirmation', 100, now() - interval '1 minute')),
  ('live', pg_temp.bk(pg_temp.u(370001), pg_temp.u(370011), '+84903700022', 'pending_confirmation', 110, now() + interval '40 hours'));
select pg_temp.as_user(pg_temp.u(370011));
select is((select it ->> 'status' from jsonb_array_elements(public.customer_list_bookings('upcoming') -> 'items') it
            where it ->> 'bookingId' = (select id::text from ids where name = 'overdue')), 'expired', 'BR-81 customer_list_bookings: chờ duyệt quá hạn → expired ngay');
select is((select it ->> 'status' from jsonb_array_elements(public.customer_list_bookings('upcoming') -> 'items') it
            where it ->> 'bookingId' = (select id::text from ids where name = 'live')), 'pending_confirmation', 'customer_list_bookings: còn hạn duyệt → vẫn pending_confirmation');
select is(public.customer_get_booking((select id from ids where name = 'overdue')) -> 'booking' ->> 'status', 'expired', 'BR-81 customer_get_booking: quá hạn duyệt → expired ngay');
select is(public.customer_get_booking((select id from ids where name = 'live')) -> 'booking' ->> 'status', 'pending_confirmation', 'customer_get_booking: còn hạn → pending_confirmation');
select is((select status from public.bookings where id = (select id from ids where name = 'overdue')), 'pending_confirmation', 'phép đọc không ghi: hàng vẫn chờ cron');

-- public_get_booking (service_role) cũng coi quá hạn là expired
insert into ids values ('pub', pg_temp.bk(pg_temp.u(370001), null, '+84903700023', 'pending_confirmation', 120, now() - interval '1 minute', 'public'));
select is(public.public_get_booking((select public_token from public.bookings where id = (select id from ids where name = 'pub'))) -> 'booking' ->> 'status',
  'expired', 'BR-81 public_get_booking: quá hạn duyệt → expired');

-- ---------------------------------------------------------------- 3. owner_create_manual_booking / owner_reschedule_booking
select pg_temp.as_user(pg_temp.u(370001));
create temp table r (name text primary key, res jsonb);
insert into r select 'man_live', public.owner_create_manual_booking(null, '{"name":"KH A","phone":"+84903700031"}'::jsonb, null,
  '{"name":"Tuỳ chọn","priceVnd":500000,"durationMin":60,"depositVnd":0}'::jsonb, (select starts_at from public.bookings where id = (select id from ids where name = 'live')));
select is(pg_temp.err((select res from r where name = 'man_live')), 'SLOT_TAKEN', 'BR-82 lịch chờ duyệt CÒN hạn vẫn chiếm giờ → SLOT_TAKEN');
insert into r select 'man_over', public.owner_create_manual_booking(null, '{"name":"KH B","phone":"+84903700032"}'::jsonb, null,
  '{"name":"Tuỳ chọn","priceVnd":500000,"durationMin":60,"depositVnd":0}'::jsonb, (select starts_at from public.bookings where id = (select id from ids where name = 'overdue')));
select is((select res ->> 'ok' from r where name = 'man_over'), 'true', 'BR-81 owner_create_manual_booking vào giờ của lịch chờ duyệt quá hạn → được');
select is((select status from public.bookings where id = (select id from ids where name = 'overdue')), 'expired', 'lịch quá hạn được hết hạn trong cùng transaction');
select is((select count(*)::int from public.booking_events where booking_id = (select id from ids where name = 'overdue') and event = 'approval_expired'), 1, 'ghi booking_events approval_expired');
select is((select approval_expires_at is null from public.bookings where id = (select id from ids where name = 'overdue')), true, 'approval_expires_at được xoá khi hết hạn');

-- dời lịch
select pg_temp.as_user(pg_temp.u(370001));
insert into r select 'man_move', public.owner_create_manual_booking(null, '{"name":"KH C","phone":"+84903700033"}'::jsonb, null,
  '{"name":"Tuỳ chọn","priceVnd":500000,"durationMin":60,"depositVnd":0}'::jsonb, now() + interval '130 hours');
insert into ids values ('over2', pg_temp.bk(pg_temp.u(370001), pg_temp.u(370011), '+84903700024', 'pending_confirmation', 150, now() - interval '1 minute'));
insert into ids values ('live2', pg_temp.bk(pg_temp.u(370001), pg_temp.u(370011), '+84903700025', 'pending_confirmation', 160, now() + interval '40 hours'));
select is((select res ->> 'ok' from r where name = 'man_move'), 'true', 'tạo lịch tay để dời');
select is(public.owner_reschedule_booking((select (res ->> 'bookingId')::uuid from r where name = 'man_move'),
  (select starts_at from public.bookings where id = (select id from ids where name = 'live2'))) ->> 'error', 'SLOT_TAKEN', 'dời vào giờ lịch chờ duyệt còn hạn → SLOT_TAKEN');
select is(public.owner_reschedule_booking((select (res ->> 'bookingId')::uuid from r where name = 'man_move'),
  (select starts_at from public.bookings where id = (select id from ids where name = 'over2'))) ->> 'ok', 'true', 'BR-81 dời vào giờ lịch chờ duyệt quá hạn → được');
select is((select status from public.bookings where id = (select id from ids where name = 'over2')), 'expired', 'lịch quá hạn bị dời đè đã hết hạn');
-- dời chính lịch đã quá hạn duyệt → không còn là lịch chiếm giờ
insert into ids values ('over3', pg_temp.bk(pg_temp.u(370001), pg_temp.u(370011), '+84903700026', 'pending_confirmation', 170, now() - interval '1 minute'));
select is(public.owner_reschedule_booking((select id from ids where name = 'over3'), now() + interval '175 hours') ->> 'error', 'INVALID_TRANSITION',
  'dời chính lịch chờ duyệt đã quá hạn → INVALID_TRANSITION (đã hết hạn)');

-- ---------------------------------------------------------------- 4. API công khai: holdHours / minNoticeHours / daysOff
select is(public.public_get_profile('photographer-t37a') -> 'profile' ->> 'holdHours', '24', 'public_get_profile.profile.holdHours');
select is(public.public_get_profile('photographer-t37a') -> 'profile' ->> 'minNoticeHours', '48', 'public_get_profile.profile.minNoticeHours');
select ok(not (public.public_get_profile('photographer-t37a')::text ~* '(phone|bank_?account|accountNo|\+84)'), 'public_get_profile không lộ SĐT/ngân hàng');

-- thợ B: có rule cho 2 thứ (hôm nay+1, +2); +1 kín lịch; +2 nghỉ (time_off cả khung); +3 không có rule
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select pg_temp.u(370002), extract(dow from (now() at time zone 'Asia/Ho_Chi_Minh')::date + d)::int, '08:00', '18:00' from generate_series(1, 2) d;
insert into public.time_off (owner_id, starts_at, ends_at) values (pg_temp.u(370002), pg_temp.at_local(2, '07:00'), pg_temp.at_local(2, '19:00'));
insert into public.clients (id, owner_id, name, phone) values (pg_temp.u(370201), pg_temp.u(370002), 'KH', '+84903700041');
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at, status, source, privacy_ack_at, privacy_version)
  values (pg_temp.u(370002), pg_temp.u(370201), 'KH', '+84903700041', 'Gói', 1000000, 0, pg_temp.at_local(1, '08:00'), pg_temp.at_local(1, '18:00'), 'confirmed', 'manual', now(), 'v1');
create temp table busy as select public.public_get_busy('photographer-t37b', pg_temp.at_local(1, '00:00'), pg_temp.at_local(4, '00:00')) as j;
select is((select j ->> 'ok' from busy), 'true', 'public_get_busy ok');
select is((select j ->> 'holdHours' from busy), '6', 'public_get_busy.holdHours');
select is((select j -> 'daysOff' from busy),
  to_jsonb(array[to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date + 2, 'YYYY-MM-DD'), to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date + 3, 'YYYY-MM-DD')]),
  'daysOff = ngày nghỉ (time_off cả khung, không có rule), không gồm ngày kín lịch');
select is(jsonb_array_length((select j -> 'busy' from busy)), 1, 'ngày kín lịch nằm ở busy, không ở daysOff');
select is((select j ->> 'minNoticeHours' from busy), '24', 'public_get_busy vẫn trả minNoticeHours');
-- ngày lệch múi giờ: khoảng [from,to) không kéo thêm ngày thừa
select is(jsonb_array_length((select public.public_get_busy('photographer-t37b', pg_temp.at_local(1, '00:00'), pg_temp.at_local(2, '00:00')) -> 'daysOff')), 0,
  'khoảng đúng một ngày +1 (có rule, không nghỉ) → daysOff rỗng');

select * from finish();
rollback;
