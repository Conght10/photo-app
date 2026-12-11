-- docs/04 §1: system_rate_limit
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select ok(not has_function_privilege('anon', 'public.system_rate_limit(text, integer, integer)', 'execute'),
  'anon cannot call rate limiter');
select ok(not has_function_privilege('authenticated', 'public.system_rate_limit(text, integer, integer)', 'execute'),
  'owners cannot call rate limiter');

set local role service_role;
select is(public.system_rate_limit('t:ip:abc', 2, 60), true, '1st request allowed');
select is(public.system_rate_limit('t:ip:abc', 2, 60), true, '2nd request allowed');
select is(public.system_rate_limit('t:ip:abc', 2, 60), false, '3rd request over the limit');
select is(public.system_rate_limit('t:ip:other', 2, 60), true, 'keys are independent');

-- hết cửa sổ → đếm lại
reset role;
update public.rate_limits set window_start = now() - interval '61 seconds' where key = 't:ip:abc';
set local role service_role;
select is(public.system_rate_limit('t:ip:abc', 2, 60), true, 'window resets after it expires');

select * from finish();
rollback;
