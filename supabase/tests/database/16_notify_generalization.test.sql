-- Bước D + D2 (docs/28 §2.15, §2.16, §7; P28-01, P28-02, P28-37, P28-42): kind mở rộng, tin cho người không phải thợ,
-- OPTED_OUT, internal_register_device, audit_log customer, is_public_source, tuỳ chọn thông báo của thợ.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000016a1', 'a16@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000016a2', 'b16@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000016c1', 'c16@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000016a1', 'photographer-t16a', 'T16A', 'v1', now()),
  ('00000000-0000-0000-0000-0000000016a2', 'photographer-t16b', 'T16B', 'v1', now());
-- 16c1: người dùng KHÔNG có hồ sơ thợ (khách có tài khoản sau này)

update public.notifications_outbox set next_attempt_at = now() + interval '1 day' where status = 'pending';

-- kind mở rộng
select lives_ok($$insert into public.notifications_outbox (user_id, kind, payload)
  values ('00000000-0000-0000-0000-0000000016a1', 'review_received', '{}')$$, 'kind mới (thợ) được nhận');
select lives_ok($$insert into public.notifications_outbox (user_id, kind, audience, payload)
  values ('00000000-0000-0000-0000-0000000016c1', 'booking_held', 'customer', '{}')$$, 'kind mới (khách) được nhận');
select throws_ok($$insert into public.notifications_outbox (user_id, kind, payload)
  values ('00000000-0000-0000-0000-0000000016a1', 'bogus_kind', '{}')$$, '23514', null, 'kind lạ bị từ chối');
select throws_ok($$insert into public.notifications_outbox (user_id, kind, audience, payload)
  values ('00000000-0000-0000-0000-0000000016a1', 'hold_limit', 'admin', '{}')$$, '23514', null, 'audience lạ bị từ chối');
delete from public.notifications_outbox where user_id in ('00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016c1');

-- P28-37: tin cho người không có profiles vẫn được lấy; timezone mặc định; trả audience
insert into public.device_tokens (user_id, expo_token, platform) values
  ('00000000-0000-0000-0000-0000000016c1', 'ExponentPushToken[ccccccccccc1]', 'ios'),
  ('00000000-0000-0000-0000-0000000016a1', 'ExponentPushToken[aaaaaaaaaaa1]', 'ios'),
  ('00000000-0000-0000-0000-0000000016a2', 'ExponentPushToken[bbbbbbbbbbb1]', 'ios');
insert into public.notifications_outbox (user_id, kind, audience, payload) values
  ('00000000-0000-0000-0000-0000000016c1', 'booking_held', 'customer', '{"x":1}');
-- D2: thợ A tắt đánh giá + nhắc ngày mai; thợ B giữ mặc định
update public.profiles set notify_new_reviews = false, notify_tomorrow = false
 where id = '00000000-0000-0000-0000-0000000016a1';
insert into public.notifications_outbox (user_id, kind, payload) values
  ('00000000-0000-0000-0000-0000000016a1', 'review_received', '{}'),
  ('00000000-0000-0000-0000-0000000016a1', 'tomorrow_reminder', '{"count":1}'),
  ('00000000-0000-0000-0000-0000000016a1', 'hold_limit', '{"pending":9}'),
  ('00000000-0000-0000-0000-0000000016a2', 'review_received', '{}');

create temp table c as select public.system_claim_notifications(50) as rows;
create temp table got as select e from c, jsonb_array_elements(c.rows) e;

select is((select e ->> 'audience' from got where e ->> 'kind' = 'booking_held'), 'customer', 'khách không có profiles: được lấy, audience = customer');
select is((select e ->> 'timeZone' from got where e ->> 'kind' = 'booking_held'), 'Asia/Ho_Chi_Minh', 'timezone mặc định cho người không có profiles');
select is((select jsonb_array_length(e -> 'tokens') from got where e ->> 'kind' = 'booking_held'), 1, 'trả token của người không phải thợ');
select is((select count(*)::int from got where e ->> 'kind' = 'hold_limit'), 1, 'tin không tắt được vẫn gửi (thợ A)');
select is((select count(*)::int from got where e ->> 'kind' = 'review_received'), 1, 'chỉ thợ B (chưa tắt) nhận review_received');
select is((select count(*)::int from got where e ->> 'kind' = 'tomorrow_reminder'), 0, 'thợ A tắt notify_tomorrow: không lấy tin nhắc');
select is((select status || ':' || last_error from public.notifications_outbox
            where user_id = '00000000-0000-0000-0000-0000000016a1' and kind = 'review_received'),
  'sent:OPTED_OUT', 'tin đã tắt: đánh dấu sent + OPTED_OUT');
select is((select attempts::int from public.notifications_outbox
            where user_id = '00000000-0000-0000-0000-0000000016a1' and kind = 'tomorrow_reminder'), 0, 'tin bị bỏ qua không tốn lần thử');

-- D2: job nhắc ngày mai tôn trọng notify_tomorrow
insert into public.clients (id, owner_id, name, phone) values
  ('00000000-0000-0000-0000-0000000016d1', '00000000-0000-0000-0000-0000000016a1', 'K', '+84911000001'),
  ('00000000-0000-0000-0000-0000000016d2', '00000000-0000-0000-0000-0000000016a2', 'K', '+84911000002');
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
                             status, source)
select o, c, 'K', ph, 'G', 1000, 0,
       (((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1) + time '10:00') at time zone 'Asia/Ho_Chi_Minh',
       (((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1) + time '11:00') at time zone 'Asia/Ho_Chi_Minh',
       'confirmed', 'manual'
  from (values ('00000000-0000-0000-0000-0000000016a1'::uuid, '00000000-0000-0000-0000-0000000016d1'::uuid, '+84911000001'),
               ('00000000-0000-0000-0000-0000000016a2'::uuid, '00000000-0000-0000-0000-0000000016d2'::uuid, '+84911000002')) v(o, c, ph);
delete from public.notifications_outbox where kind = 'tomorrow_reminder';
select public.system_enqueue_tomorrow_reminders();
select is((select count(*)::int from public.notifications_outbox where kind = 'tomorrow_reminder'
            and user_id = '00000000-0000-0000-0000-0000000016a1'), 0, 'job nhắc: bỏ thợ đã tắt notify_tomorrow');
select is((select count(*)::int from public.notifications_outbox where kind = 'tomorrow_reminder'
            and user_id = '00000000-0000-0000-0000-0000000016a2'), 1, 'job nhắc: vẫn nhắc thợ chưa tắt');

-- internal_register_device: lõi dùng chung, không ai gọi trực tiếp
select ok(not has_function_privilege('anon', 'public.internal_register_device(uuid, text, text)', 'execute'), 'anon không execute internal_register_device');
select ok(not has_function_privilege('authenticated', 'public.internal_register_device(uuid, text, text)', 'execute'), 'authenticated không execute internal_register_device');
select ok(not has_function_privilege('service_role', 'public.internal_register_device(uuid, text, text)', 'execute'), 'service_role không execute internal_register_device');
select is(public.internal_register_device('00000000-0000-0000-0000-0000000016c1', 'ExponentPushToken[ccccccccccc2]', 'android'),
  '{"ok":true}'::jsonb, 'internal_register_device: người không phải thợ đăng ký được');
select is(public.internal_register_device('00000000-0000-0000-0000-0000000016c1', 'bad token', 'android') ->> 'error', 'VALIDATION',
  'internal_register_device: token sai định dạng');
select is(public.internal_register_device(null, 'ExponentPushToken[ccccccccccc3]', 'ios') ->> 'error', 'NOT_FOUND', 'internal_register_device: không có user');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000016c1","role":"authenticated"}', true);
select is(public.owner_register_device('ExponentPushToken[ccccccccccc4]', 'ios') ->> 'error', 'NOT_FOUND',
  'owner_register_device: người không có hồ sơ thợ bị từ chối (giữ hành vi)');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000016a2","role":"authenticated"}', true);
select is(public.owner_register_device('ExponentPushToken[ccccccccccc2]', 'android'), '{"ok":true}'::jsonb,
  'owner_register_device: thợ đăng ký; token chuyển sang tài khoản hiện tại');
-- D2: thợ tự tắt/bật thông báo qua column grant; không sửa của người khác
select lives_ok($$update public.profiles set notify_new_reviews = false where id = '00000000-0000-0000-0000-0000000016a2'$$,
  'thợ tự tắt notify_new_reviews');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000016a1'), 0, 'không thấy hồ sơ thợ khác (RLS)');
select throws_ok($$update public.profiles set plan = 'pro' where id = '00000000-0000-0000-0000-0000000016a2'$$, '42501', null,
  'cột ngoài danh sách grant vẫn bị chặn');
reset role;
select is((select user_id::text from public.device_tokens where expo_token = 'ExponentPushToken[ccccccccccc2]'),
  '00000000-0000-0000-0000-0000000016a2', 'token đổi chủ theo thiết bị');

-- P28-42: xoá auth.users cascade token + outbox của người không phải thợ
delete from auth.users where id = '00000000-0000-0000-0000-0000000016c1';
select is((select count(*)::int from public.device_tokens where user_id = '00000000-0000-0000-0000-0000000016c1')
        + (select count(*)::int from public.notifications_outbox where user_id = '00000000-0000-0000-0000-0000000016c1'), 0,
  'xoá auth.users cascade device_tokens + notifications_outbox');

-- audit_log: actor 'customer' + subject_user_id; vẫn append-only
select lives_ok($$insert into public.audit_log (actor, subject_user_id, action) values
  ('customer', '00000000-0000-0000-0000-0000000016c9', 'customer_created')$$, 'audit_log nhận actor = customer + subject_user_id');
select throws_ok($$insert into public.audit_log (actor, action) values ('stranger', 'x')$$, '23514', null, 'actor lạ bị từ chối');
select throws_ok($$update public.audit_log set action = 'y' where action = 'customer_created'$$, '42501', 'APPEND_ONLY', 'audit_log vẫn append-only');

-- is_public_source
select is((select array[public.is_public_source('public'), public.is_public_source('app'), public.is_public_source('manual')]),
  array[true, true, false], 'is_public_source: public/app = true, manual = false');
select ok(not has_function_privilege('authenticated', 'public.is_public_source(text)', 'execute')
      and not has_function_privilege('anon', 'public.is_public_source(text)', 'execute'), 'is_public_source: nội bộ');

select * from finish();
rollback;
