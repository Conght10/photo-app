-- RPC thợ / vận hành / job hệ thống: BF-06..BF-15, docs/15 §4
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ad', 'op@test.local', 'authenticated', 'authenticated');
insert into public.operators (user_id, role) values ('00000000-0000-0000-0000-0000000000ad', 'admin');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-00000000000a', 'photographer-a', 'A', 'v1', now()),
  ('00000000-0000-0000-0000-00000000000b', 'photographer-b', 'B', 'v1', now());
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Chân dung', 1500000, 60, 30);
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select '00000000-0000-0000-0000-00000000000a', d, '06:00', '22:00' from generate_series(0, 6) d;
insert into public.clients (id, owner_id, name, phone) values
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000b', 'Khách B', '+84908888888');
insert into public.reserved_slugs values ('admin') on conflict do nothing;

create function pg_temp.at_vn(days integer, hours integer) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + make_interval(days => days, hours => hours))
         at time zone 'Asia/Ho_Chi_Minh'
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_owner(p_uid text, p_fresh_auth boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated',
    'amr', case when p_fresh_auth
                then json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint))
                else '[]'::json end)::text, true)
$$;
create temp table r (name text primary key, res jsonb);
grant all on r to authenticated;

-- ================================================================ thợ A
set local role authenticated;
select pg_temp.as_owner('00000000-0000-0000-0000-00000000000a');

-- BF-12 đổi slug
select is((public.owner_change_slug('studio-a') ->> 'ok')::boolean, true, 'owner can change slug');
select is(pg_temp.err(public.owner_change_slug('studio-a2')), 'SLUG_COOLDOWN', 'slug change limited to once per 30 days');

-- BF-06 booking thủ công
insert into r values ('paid', public.owner_create_manual_booking(null,
  '{"name":"Khách thủ công","phone":"+84903000001"}', '00000000-0000-0000-0000-0000000000a1', null,
  pg_temp.at_vn(2, 9), 450000));
select is((select res ->> 'status' from r where name = 'paid'), 'confirmed', 'manual booking with deposit is confirmed');
select is((select amount_vnd from public.payments p join r on (r.res ->> 'bookingId')::uuid = p.booking_id
            where r.name = 'paid' and p.kind = 'deposit'), 450000::bigint, 'manual deposit recorded');

insert into r values ('unpaid', public.owner_create_manual_booking(null,
  '{"name":"Khách chưa cọc","phone":"+84903000002"}', '00000000-0000-0000-0000-0000000000a1', null,
  pg_temp.at_vn(2, 14), 0));
select is((select res ->> 'status' from r where name = 'unpaid'), 'awaiting_deposit',
  'manual booking without deposit awaits deposit');
select is((select hold_expires_at from public.bookings b join r on (r.res ->> 'bookingId')::uuid = b.id
            where r.name = 'unpaid'), null, 'manual awaiting booking has no hold expiry');

select is(pg_temp.err(public.owner_create_manual_booking(null, '{"name":"X","phone":"+84903000003"}',
  '00000000-0000-0000-0000-0000000000a1', null, pg_temp.at_vn(2, 9) + interval '30 minutes', 0)), 'SLOT_TAKEN',
  'manual booking cannot overlap');
select is(pg_temp.err(public.owner_create_manual_booking(null, '{"name":"X","phone":"+84903000003"}',
  null, '{"name":"Tuỳ chỉnh","priceVnd":100000,"durationMin":5}', pg_temp.at_vn(4, 9), 0)), 'VALIDATION',
  'custom service validated');
select is((public.owner_create_manual_booking(null, '{"name":"X","phone":"+84903000003"}',
  null, '{"name":"Tuỳ chỉnh","priceVnd":100000,"durationMin":30,"depositVnd":0}', pg_temp.at_vn(4, 9), 0) ->> 'status'),
  'confirmed', 'custom service without deposit is confirmed');
select is(pg_temp.err(public.owner_create_manual_booking('00000000-0000-0000-0000-0000000000c2', null,
  '00000000-0000-0000-0000-0000000000a1', null, pg_temp.at_vn(5, 9), 0)), 'NOT_FOUND',
  'cannot book with another photographer''s client');

-- BF-07 dời lịch
select is((public.owner_reschedule_booking((select (res ->> 'bookingId')::uuid from r where name = 'unpaid'),
  pg_temp.at_vn(3, 10)) ->> 'ok')::boolean, true, 'reschedule to a free slot');
select is(pg_temp.err(public.owner_reschedule_booking((select (res ->> 'bookingId')::uuid from r where name = 'unpaid'),
  pg_temp.at_vn(2, 9))), 'SLOT_TAKEN', 'reschedule cannot overlap');
select is((select ends_at - starts_at from public.bookings where id = (select (res ->> 'bookingId')::uuid from r where name = 'unpaid')),
  interval '60 minutes', 'reschedule keeps duration');

-- ghi thu phần còn lại
select is((public.owner_record_balance((select (res ->> 'bookingId')::uuid from r where name = 'paid'), 1050000) ->> 'ok')::boolean,
  true, 'balance recorded on confirmed booking');
select is(pg_temp.err(public.owner_record_balance((select (res ->> 'bookingId')::uuid from r where name = 'unpaid'), 1000)),
  'INVALID_TRANSITION', 'no balance on booking awaiting deposit');

-- tạo lại link thanh toán
insert into r values ('rotated', public.owner_rotate_booking_token((select (res ->> 'bookingId')::uuid from r where name = 'unpaid')));
select isnt((select res ->> 'publicToken' from r where name = 'rotated'), (select res ->> 'publicToken' from r where name = 'unpaid'),
  'token rotated');

-- push token
select is(pg_temp.err(public.owner_register_device('not-a-token', 'android')), 'VALIDATION', 'invalid push token rejected');
select is((public.owner_register_device('ExponentPushToken[abcdefghij123]', 'android') ->> 'ok')::boolean, true,
  'push token registered');
reset role;

-- ================================================================ hệ thống / dịch vụ
select is(pg_temp.err(public.public_get_booking((select res ->> 'publicToken' from r where name = 'unpaid'))), 'NOT_FOUND',
  'old token no longer works after rotation');
select is((public.public_get_profile('photographer-a') ->> 'redirectTo'), 'studio-a', 'old slug redirects (BF-12)');
select is(public.system_expire_holds('00000000-0000-0000-0000-00000000000a'), 0, 'manual awaiting booking is not expired by the hold job');

-- huỷ hàng loạt: 2 lịch giữ công khai, 1 đã báo chuyển
insert into r values ('h1', public.public_create_booking('studio-a', '00000000-0000-0000-0000-0000000000a1',
  pg_temp.at_vn(6, 9), '{"name":"Spam 1","phone":"+84904000001"}', null, null, 'p1'));
insert into r values ('h2', public.public_create_booking('studio-a', '00000000-0000-0000-0000-0000000000a1',
  pg_temp.at_vn(6, 12), '{"name":"Thật","phone":"+84904000002"}', null, null, 'p1'));
select public.public_claim_paid((select res ->> 'publicToken' from r where name = 'h2'));

-- BF-15 báo cáo vi phạm
select is((public.public_report_profile('photographer-b', 'scam', 'Lừa cọc', null) ->> 'ok')::boolean, true, 'abuse report stored');
select is(pg_temp.err(public.public_report_profile('photographer-b', 'spam-reason', null, null)), 'VALIDATION',
  'report reason validated');

set local role authenticated;
select pg_temp.as_owner('00000000-0000-0000-0000-00000000000a');
select is((public.owner_cancel_pending_bulk(now() - interval '1 hour') ->> 'cancelled')::int, 1,
  'bulk cancel skips holds already claimed as paid');

-- ================================================================ thợ B
select pg_temp.as_owner('00000000-0000-0000-0000-00000000000b');
select is(pg_temp.err(public.owner_change_slug('admin')), 'SLUG_UNAVAILABLE', 'reserved slug rejected');
select is(pg_temp.err(public.owner_change_slug('photographer-a')), 'SLUG_UNAVAILABLE',
  'another owner''s released slug is held for 90 days');
select is(pg_temp.err(public.owner_reschedule_booking((select (res ->> 'bookingId')::uuid from r where name = 'paid'),
  pg_temp.at_vn(7, 9))), 'NOT_FOUND', 'B cannot reschedule A''s booking');
select is(pg_temp.err(public.owner_rotate_booking_token((select (res ->> 'bookingId')::uuid from r where name = 'paid'))),
  'NOT_FOUND', 'B cannot rotate A''s token');
select is((public.owner_register_device('ExponentPushToken[abcdefghij123]', 'ios') ->> 'ok')::boolean, true,
  'device moving to another account');
select throws_ok($$select public.admin_suspend_profile('00000000-0000-0000-0000-00000000000a', 'reason long', '00000000-0000-0000-0000-0000000000ad')$$,
  '42501', null, 'owners cannot call admin RPCs');
select throws_ok($$select public.system_purge()$$, '42501', null, 'owners cannot call system RPCs');
reset role;

select is((select user_id::text from public.device_tokens where expo_token = 'ExponentPushToken[abcdefghij123]'),
  '00000000-0000-0000-0000-00000000000b', 'push token re-assigned to the current account');

-- ================================================================ vận hành
select throws_ok($$select public.admin_suspend_profile('00000000-0000-0000-0000-00000000000b', '', '00000000-0000-0000-0000-0000000000ad')$$,
  '22023', 'REASON_REQUIRED', 'admin actions require a reason');
select is((public.admin_suspend_profile('00000000-0000-0000-0000-00000000000b', 'Báo cáo lừa đảo #1', '00000000-0000-0000-0000-0000000000ad') ->> 'ok')::boolean,
  true, 'operator suspends a profile');
select is(pg_temp.err(public.public_get_profile('photographer-b')), 'NOT_FOUND', 'suspended profile is hidden');
select is((public.admin_unsuspend_profile('00000000-0000-0000-0000-00000000000b', 'Đã xác minh, gỡ khoá', '00000000-0000-0000-0000-0000000000ad') ->> 'ok')::boolean,
  true, 'operator unsuspends');
select is((public.admin_close_report((select id from public.abuse_reports limit 1), 'dismissed', 'Không đủ căn cứ', '00000000-0000-0000-0000-0000000000ad') ->> 'ok')::boolean,
  true, 'operator closes report');
select is((public.admin_set_plan('00000000-0000-0000-0000-00000000000a', current_date + 30, 99000, 'PRO A', 'Đã nhận chuyển khoản', '00000000-0000-0000-0000-0000000000ad')
  ->> 'ok')::boolean, true, 'operator records Pro payment');
select is((select plan from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'pro', 'plan upgraded');
select is((public.admin_export_owner_data('00000000-0000-0000-0000-00000000000a', 'Yêu cầu xuất dữ liệu', '00000000-0000-0000-0000-0000000000ad') -> 'data' -> 'bookings' -> 0 ? 'public_token'),
  false, 'export excludes access tokens');
select is((select count(*)::int from public.audit_log where actor = 'operator'), 5, 'every operator action audited');

-- ================================================================ xoá tài khoản (BF-13)
set local role authenticated;
select pg_temp.as_owner('00000000-0000-0000-0000-00000000000a');
select is(pg_temp.err(public.owner_request_account_deletion()), 'REAUTH_REQUIRED', 'account deletion requires re-auth');
select pg_temp.as_owner('00000000-0000-0000-0000-00000000000a', true);
select is((public.owner_request_account_deletion() ->> 'ok')::boolean, true, 'account deletion requested');
reset role;

select is(pg_temp.err(public.public_get_profile('studio-a')), 'NOT_FOUND', 'deleted profile hidden immediately');
update public.profiles set deleted_at = now() - interval '31 days' where id = '00000000-0000-0000-0000-00000000000a';
select is(public.system_hard_delete(), 1, 'hard delete after 30 days');
select is((select count(*)::int from public.bookings where owner_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'bookings removed with the account');
select is((select count(*)::int from public.subscriptions where owner_id is null and reference = 'PRO A'), 1,
  'payment records kept but detached from the deleted account');

select is((select count(*)::int from cron.job where jobname like 'shotbook-%'), 22, 'all 22 system jobs scheduled in pg_cron (8 jobs + notify + media + media-gc + 2 verification + 3 review + expire-actions + 2 customer lifecycle + 3 discovery)');

select * from finish();
rollback;
