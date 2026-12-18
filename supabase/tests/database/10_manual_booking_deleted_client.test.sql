-- owner_create_manual_booking từ chối p_client_id của khách đã xoá mềm (docs/15; BR-10 không đổi)
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000010a1', 'o10@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000010a1', 'photographer-t10', 'T10', 'v1', now());
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent) values
  ('00000000-0000-0000-0000-0000000010b1', '00000000-0000-0000-0000-0000000010a1', 'Chân dung', 1000000, 60, 30);
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select '00000000-0000-0000-0000-0000000010a1', d, '06:00', '22:00' from generate_series(0, 6) d;
insert into public.clients (id, owner_id, name, phone, deleted_at) values
  ('00000000-0000-0000-0000-0000000010c1', '00000000-0000-0000-0000-0000000010a1', 'Còn', '+84910000001', null),
  ('00000000-0000-0000-0000-0000000010c2', '00000000-0000-0000-0000-0000000010a1', 'Đã xoá', '+84910000002', now());

create function pg_temp.t1() returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + interval '3 days 10 hours')
         at time zone 'Asia/Ho_Chi_Minh'
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000010a1","role":"authenticated"}', true);

select is(pg_temp.err(public.owner_create_manual_booking(
  '00000000-0000-0000-0000-0000000010c2', null, '00000000-0000-0000-0000-0000000010b1', null,
  pg_temp.t1(), 0, null, null)), 'NOT_FOUND', 'soft-deleted p_client_id is rejected');
reset role;
select is((select count(*)::int from public.bookings where client_id = '00000000-0000-0000-0000-0000000010c2'), 0,
  'no booking was created for the deleted client');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000010a1","role":"authenticated"}', true);
select is((public.owner_create_manual_booking(
  '00000000-0000-0000-0000-0000000010c1', null, '00000000-0000-0000-0000-0000000010b1', null,
  pg_temp.t1(), 0, null, null) ->> 'ok')::boolean, true, 'live p_client_id still works');
select is(pg_temp.err(public.owner_create_manual_booking(
  '00000000-0000-0000-0000-0000000010ff', null, '00000000-0000-0000-0000-0000000010b1', null,
  pg_temp.t1() + interval '3 hours', 0, null, null)), 'NOT_FOUND', 'unknown p_client_id is NOT_FOUND');
reset role;
select is((select deleted_at is not null from public.clients where id = '00000000-0000-0000-0000-0000000010c2'), true,
  'deleted client stays deleted');

select * from finish();
rollback;
