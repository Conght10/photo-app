-- owner_set_availability: thay giờ rảnh trong một giao dịch (docs/04 §3, docs/13)
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000011a1', 'a11@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000011a2', 'b11@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000011a1', 'photographer-t11a', 'A', 'v1', now()),
  ('00000000-0000-0000-0000-0000000011a2', 'photographer-t11b', 'B', 'v1', now());
insert into public.availability_rules (owner_id, weekday, start_time, end_time) values
  ('00000000-0000-0000-0000-0000000011a1', 1, '09:00', '17:00'),
  ('00000000-0000-0000-0000-0000000011a2', 2, '08:00', '12:00');

create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.mine() returns text language sql stable as $$
  select coalesce(string_agg(weekday || '@' || to_char(start_time, 'HH24:MI') || '-' || to_char(end_time, 'HH24:MI'),
                             ',' order by weekday, start_time), '')
    from public.availability_rules where owner_id = '00000000-0000-0000-0000-0000000011a1'
$$;

-- anon không gọi được
set local role anon;
select throws_ok($$select public.owner_set_availability('[]'::jsonb)$$, '42501', null, 'anon cannot call');
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000011a1","role":"authenticated"}', true);

select is((public.owner_set_availability(
  '[{"weekday":1,"start":"08:00","end":"12:00"},{"weekday":1,"start":"12:00","end":"18:00"},{"weekday":0,"start":"09:30","end":"11:00"}]'
  ) ->> 'ok')::boolean, true, 'owner sets own rules (touching ranges allowed)');
select is(pg_temp.mine(), '0@09:30-11:00,1@08:00-12:00,1@12:00-18:00', 'old rules replaced by the batch');

-- không đụng dữ liệu thợ khác
reset role;
select is((select start_time::text from public.availability_rules
            where owner_id = '00000000-0000-0000-0000-0000000011a2'), '08:00:00', 'other owner rules untouched');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000011a1","role":"authenticated"}', true);

-- đầu vào sai: giữ nguyên bản cũ (atomic)
select is(pg_temp.err(public.owner_set_availability(
  '[{"weekday":2,"start":"08:00","end":"10:00"},{"weekday":9,"start":"08:00","end":"10:00"}]')),
  'VALIDATION', 'weekday out of range rejected');
select is(pg_temp.err(public.owner_set_availability('[{"weekday":2,"start":"10:00","end":"10:00"}]')),
  'VALIDATION', 'start = end rejected');
select is(pg_temp.err(public.owner_set_availability('[{"weekday":2,"start":"18:00","end":"09:00"}]')),
  'VALIDATION', 'end before start rejected');
select is(pg_temp.err(public.owner_set_availability('[{"weekday":2,"start":"9:00","end":"10:00"}]')),
  'VALIDATION', 'bad time format rejected');
select is(pg_temp.err(public.owner_set_availability('[{"weekday":2,"start":"09:00","end":"24:00"}]')),
  'VALIDATION', 'time out of range rejected');
select is(pg_temp.err(public.owner_set_availability(
  '[{"weekday":3,"start":"09:00","end":"12:00"},{"weekday":3,"start":"11:00","end":"14:00"}]')),
  'VALIDATION', 'overlapping ranges on the same weekday rejected');
select is(pg_temp.err(public.owner_set_availability('{"weekday":1}')), 'VALIDATION', 'non-array rejected');
select is(pg_temp.err(public.owner_set_availability('[{"weekday":"1","start":"09:00","end":"10:00"}]')),
  'VALIDATION', 'weekday as string rejected');
select is(pg_temp.mine(), '0@09:30-11:00,1@08:00-12:00,1@12:00-18:00', 'invalid batches leave old rules intact (atomic)');

select is((public.owner_set_availability('[]') ->> 'ok')::boolean, true, 'empty array clears own rules');
select is(pg_temp.mine(), '', 'rules are empty after clearing');
reset role;

select * from finish();
rollback;
