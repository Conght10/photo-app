-- owner_rotate_booking_token: kiểm trạng thái ở server (docs/13 §5, BR-14)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000012a1', 'a12@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000012a2', 'b12@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000012a1', 'photographer-t12a', 'A', 'v1', now()),
  ('00000000-0000-0000-0000-0000000012a2', 'photographer-t12b', 'B', 'v1', now());
insert into public.clients (id, owner_id, name, phone) values
  ('00000000-0000-0000-0000-0000000012c1', '00000000-0000-0000-0000-0000000012a1', 'K', '+84912000001');

-- mỗi trạng thái một booking, giờ khác nhau (trạng thái không chiếm giờ không vướng exclusion)
insert into public.bookings (id, owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
                             starts_at, ends_at, status, source)
select ('00000000-0000-0000-0000-00000000120' || n)::uuid, '00000000-0000-0000-0000-0000000012a1',
       '00000000-0000-0000-0000-0000000012c1', 'K', '+84912000001', 'Gói', 1000000, 300000,
       now() + (n || ' days')::interval, now() + (n || ' days')::interval + interval '1 hour', st, 'manual'
  from (values (1, 'awaiting_deposit'), (2, 'pending_confirmation'), (3, 'confirmed'), (4, 'completed'),
               (5, 'no_show'), (6, 'cancelled'), (7, 'expired')) v(n, st);

create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.tok(n int) returns text language sql stable as $$
  select public_token from public.bookings where id = ('00000000-0000-0000-0000-00000000120' || n)::uuid $$;

create temp table before_tok as select n, pg_temp.tok(n) as t from generate_series(1, 7) n;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000012a1","role":"authenticated"}', true);

select is((public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001201') ->> 'ok')::boolean, true, 'awaiting_deposit may rotate');
select is((public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001202') ->> 'ok')::boolean, true, 'pending_confirmation may rotate');
select is((public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001203') ->> 'ok')::boolean, true, 'confirmed may rotate (leak revocation)');
select is((public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001204') ->> 'ok')::boolean, true, 'completed may rotate (summary page is still viewable)');
select is((public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001205') ->> 'ok')::boolean, true, 'no_show may rotate');
select is(pg_temp.err(public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001206')), 'INVALID_TRANSITION', 'cancelled cannot rotate');
select is(pg_temp.err(public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001207')), 'INVALID_TRANSITION', 'expired cannot rotate');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000012a2","role":"authenticated"}', true);
select is(pg_temp.err(public.owner_rotate_booking_token('00000000-0000-0000-0000-000000001203')), 'NOT_FOUND', 'other owner gets NOT_FOUND');
reset role;

select is((select count(*)::int from before_tok b where b.n <= 5 and pg_temp.tok(b.n) is distinct from b.t), 5,
  'allowed statuses got a new token');
select is((select count(*)::int from before_tok b where b.n >= 6 and pg_temp.tok(b.n) = b.t), 2,
  'rejected statuses keep their token');
select is((select count(*)::int from public.booking_events where event = 'token_rotated'
            and owner_id = '00000000-0000-0000-0000-0000000012a1'), 5, 'one token_rotated event per successful rotation');

select * from finish();
rollback;
