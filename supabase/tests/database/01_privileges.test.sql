-- Ma trận phân quyền: docs/13-authorization.md §7
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ---------------------------------------------------------------- fixtures (chạy với quyền postgres)
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', 'authenticated', 'authenticated');

insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-00000000000a', 'photographer-a', 'A', 'v1', now()),
  ('00000000-0000-0000-0000-00000000000b', 'photographer-b', 'B', 'v1', now());

insert into public.packages (id, owner_id, name, price_vnd, duration_min) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Gói A', 1000000, 60),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'Gói B', 1000000, 60);

insert into public.clients (id, owner_id, name, phone) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000b', 'Khách của B', '+84901111111');

-- ---------------------------------------------------------------- anon: không chạm gì
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select * from public.packages', '42501', null, 'anon cannot read packages');
select throws_ok('select * from public.bookings', '42501', null, 'anon cannot read bookings');
select throws_ok('select * from public.clients', '42501', null, 'anon cannot read clients');
select throws_ok($$select public.public_get_profile('photographer-a')$$, '42501', null,
  'anon cannot call public_* RPC');
select throws_ok($$select public.owner_set_booking_status(gen_random_uuid(), 'confirmed')$$, '42501', null,
  'anon cannot call owner_* RPC');
reset role;

-- ---------------------------------------------------------------- authenticated: thợ A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select results_eq('select count(*)::int from public.profiles', array[1], 'A sees only own profile');
select results_eq('select count(*)::int from public.packages', array[1], 'A sees only own packages');
select results_eq('select count(*)::int from public.clients', array[0], 'A cannot see clients of B');

select is_empty(
  $$update public.packages set name = 'hack'
     where owner_id = '00000000-0000-0000-0000-00000000000b' returning 1$$,
  'A cannot update packages of B');
select throws_ok(
  $$insert into public.packages (owner_id, name, price_vnd, duration_min)
    values ('00000000-0000-0000-0000-00000000000b', 'x', 1, 60)$$,
  '42501', null, 'A cannot insert a package for B');
select lives_ok(
  $$insert into public.packages (name, price_vnd, duration_min) values ('Gói mới', 500000, 30)$$,
  'A can insert own package (owner_id defaults to auth.uid())');

select throws_ok($$update public.profiles set slug = 'hijack'$$, '42501', null, 'slug only via RPC');
select throws_ok($$update public.profiles set bank_account_no = '123456'$$, '42501', null,
  'bank account only via RPC (BR-12)');
select throws_ok($$update public.profiles set plan = 'pro'$$, '42501', null, 'plan only via operator');
select throws_ok($$update public.profiles set status = 'active'$$, '42501', null, 'status only via operator');
select lives_ok($$update public.profiles set bio = 'Xin chào'$$, 'A can update allowed profile columns');

select throws_ok($$insert into public.bookings (owner_id) values ('00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'bookings cannot be inserted directly');
select throws_ok($$update public.bookings set status = 'confirmed'$$, '42501', null,
  'bookings cannot be updated directly');
select throws_ok('delete from public.booking_events', '42501', null, 'booking_events not deletable');
select throws_ok('select * from public.rate_limits', '42501', null, 'rate_limits is service-only');
select throws_ok('select * from public.abuse_reports', '42501', null, 'abuse_reports is service-only');
select throws_ok(
  $$select public.public_create_booking('photographer-b', gen_random_uuid(), now(), '{}'::jsonb, null, null, 'v1')$$,
  '42501', null, 'authenticated cannot call public_* RPC');
select throws_ok($$select public.system_expire_holds()$$, '42501', null,
  'authenticated cannot call system_* RPC');
reset role;

select * from finish();
rollback;
