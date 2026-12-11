-- BR-07: thợ không xác nhận được hold công khai đã quá hạn dù pg_cron chưa chạy
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000006a', 'e@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-00000000006a', 'photographer-expiry', 'E', 'v1', now());
insert into public.clients (id, owner_id, name, phone) values
  ('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-00000000006a', 'Khách E', '+84907777777');
insert into public.bookings (id, owner_id, client_id, client_name, client_phone, package_name,
                             total_vnd, deposit_vnd, starts_at, ends_at, status, source,
                             hold_expires_at, privacy_ack_at, privacy_version) values
  -- quá hạn 1 phút, cron chưa chạy
  ('00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-00000000006a',
   '00000000-0000-0000-0000-0000000006c1', 'Khách E', '+84907777777', 'Chân dung',
   1000000, 300000, now() + interval '3 days', now() + interval '3 days 1 hour',
   'awaiting_deposit', 'public', now() - interval '1 minute', now(), 'privacy-test'),
  -- còn hạn
  ('00000000-0000-0000-0000-0000000006b2', '00000000-0000-0000-0000-00000000006a',
   '00000000-0000-0000-0000-0000000006c1', 'Khách E', '+84907777777', 'Chân dung',
   1000000, 300000, now() + interval '4 days', now() + interval '4 days 1 hour',
   'awaiting_deposit', 'public', now() + interval '1 hour', now(), 'privacy-test');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000006a","role":"authenticated"}', true);

select is(public.owner_set_booking_status('00000000-0000-0000-0000-0000000006b1', 'confirmed') ->> 'error',
          'INVALID_TRANSITION', 'BR-07: cannot confirm a public hold past its expiry');
select is(public.owner_set_booking_status('00000000-0000-0000-0000-0000000006b2', 'confirmed') ->> 'status',
          'confirmed', 'BR-15: a live hold can still be confirmed');
reset role;

select is((select status from public.bookings where id = '00000000-0000-0000-0000-0000000006b1'),
          'expired', 'BR-07: past-due hold is expired immediately');
select is((select count(*)::int from public.booking_events
            where booking_id = '00000000-0000-0000-0000-0000000006b1'
              and actor = 'system' and to_status = 'expired'), 1, 'BR-11: expiry logged as system event');
select is((select count(*)::int from public.payments
            where booking_id = '00000000-0000-0000-0000-0000000006b1'), 0, 'no deposit recorded for expired hold');
select is((select count(*)::int from public.payments
            where booking_id = '00000000-0000-0000-0000-0000000006b2' and kind = 'deposit'), 1,
          'deposit recorded for confirmed hold');
select ok(has_function_privilege('authenticated',
          'public.owner_set_booking_status(uuid, text, bigint, bigint, text)', 'execute')
          and not has_function_privilege('anon',
          'public.owner_set_booking_status(uuid, text, bigint, bigint, text)', 'execute'),
          'privileges unchanged');

select * from finish();
rollback;
