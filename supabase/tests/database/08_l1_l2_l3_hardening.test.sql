-- L1 avatar chỉ là đường dẫn Storage · L2 search_path của hàm SECURITY DEFINER · L3 FK notify → auth.users
-- (docs/21 §10; docs/14 SEC; docs/28 §2.15). Không có BR nghiệp vụ trực tiếp; BR-12 không bị đụng.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000008a1', 'o1@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000008a2', 'o2@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000008c1', 'cust@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000008a1', 'photographer-l1', 'L1', 'v1', now()),
  ('00000000-0000-0000-0000-0000000008a2', 'photographer-l2', 'L2', 'v1', now());

-- ---------------------------------------------------------------- L1
select lives_ok($$update public.profiles set avatar_url = null where slug = 'photographer-l1'$$, 'L1: null avatar ok');
select lives_ok($$update public.profiles set avatar_url = '00000000-0000-0000-0000-0000000008a1/m1/avatar.webp'
  where slug = 'photographer-l1'$$, 'L1: storage object path ok');
select throws_ok($$update public.profiles set avatar_url = 'https://evil.example/pixel.png' where slug = 'photographer-l1'$$,
  '23514', null, 'L1: external https URL rejected');
select throws_ok($$update public.profiles set avatar_url = 'http://evil.example/x.png' where slug = 'photographer-l1'$$,
  '23514', null, 'L1: http URL rejected');
select throws_ok($$update public.profiles set avatar_url = '//evil.example/x.png' where slug = 'photographer-l1'$$,
  '23514', null, 'L1: protocol-relative URL rejected');
select throws_ok($$update public.profiles set avatar_url = 'a/../../b.png' where slug = 'photographer-l1'$$,
  '23514', null, 'L1: path traversal rejected');
select throws_ok($$update public.profiles set avatar_url = 'data:image/png;base64,AAAA' where slug = 'photographer-l1'$$,
  '23514', null, 'L1: data URI rejected');
select is((public.public_get_profile('photographer-l1') -> 'profile' ->> 'avatarUrl'),
  '00000000-0000-0000-0000-0000000008a1/m1/avatar.webp', 'L1: public_get_profile returns the stored path only');

-- ---------------------------------------------------------------- L2
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef
              and p.proconfig is distinct from array['search_path=public, pg_temp']),
  0, 'L2: every SECURITY DEFINER function in public has search_path = public, pg_temp');
select cmp_ok((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.prosecdef), '>', 20, 'L2: sanity - DEFINER functions exist');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef
              and (p.proacl is null
                   or exists (select 1 from aclexplode(p.proacl) a
                               where a.grantee = 0 and a.privilege_type = 'EXECUTE'))),
  0, 'L2: no SECURITY DEFINER function in public grants EXECUTE to PUBLIC');

-- ---------------------------------------------------------------- L3
select is((select confrelid::regclass::text from pg_constraint where conname = 'device_tokens_user_id_fkey'),
  'auth.users', 'L3: device_tokens.user_id references auth.users');
select is((select confrelid::regclass::text from pg_constraint where conname = 'notifications_outbox_user_id_fkey'),
  'auth.users', 'L3: notifications_outbox.user_id references auth.users');

-- người không phải thợ có thể có token + tin, và được claim (timezone mặc định)
update public.notifications_outbox set next_attempt_at = now() + interval '1 day' where status = 'pending';
insert into public.device_tokens (user_id, expo_token, platform) values
  ('00000000-0000-0000-0000-0000000008c1', 'ExponentPushToken[cccccccccccc]', 'ios'),
  ('00000000-0000-0000-0000-0000000008a2', 'ExponentPushToken[dddddddddddd]', 'android');
select lives_ok($$insert into public.notifications_outbox (user_id, kind, payload, audience)
  values ('00000000-0000-0000-0000-0000000008c1', 'bank_changed', '{"accountLast4":"1234"}', 'customer')$$,
  'L3: outbox row for a non-photographer user is accepted');
insert into public.notifications_outbox (user_id, kind, payload) values
  ('00000000-0000-0000-0000-0000000008a2', 'hold_limit', '{"pending":10}');
create temp table c as select public.system_claim_notifications(10) as rows;
create temp table ids as select e from c, jsonb_array_elements(c.rows) e;
select is((select count(*)::int from ids), 2, 'L3: claim returns both photographer and non-photographer rows');
select is((select e ->> 'timeZone' from ids where e ->> 'audience' = 'customer'), 'Asia/Ho_Chi_Minh',
  'L3: non-photographer gets default timezone');
select is((select e -> 'tokens' ->> 0 from ids where e ->> 'audience' = 'customer'),
  'ExponentPushToken[cccccccccccc]', 'L3: non-photographer tokens returned');
select is((select e ->> 'audience' from ids where e ->> 'kind' = 'hold_limit'), 'owner',
  'L3: photographer flow unchanged (audience defaults to owner)');

-- thợ vẫn đăng ký thiết bị qua RPC
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000008a1',
  'role', 'authenticated')::text, true);
set local role authenticated;
select is((public.owner_register_device('ExponentPushToken[eeeeeeeeeeee]', 'ios') ->> 'ok')::boolean, true,
  'L3: photographer still registers a device');
-- RLS device_tokens: chỉ chủ sở hữu
select is((select count(*)::int from public.device_tokens), 1, 'L3: RLS - owner sees only own device tokens');
select is((select count(*)::int from public.device_tokens where user_id <> auth.uid()), 0,
  'L3: RLS - cannot read others'' tokens');
select throws_ok($$insert into public.device_tokens (user_id, expo_token, platform)
  values ('00000000-0000-0000-0000-0000000008a1', 'ExponentPushToken[ffffffffffff]', 'ios')$$,
  '42501', null, 'L3: RLS - no direct insert (RPC only)');
delete from public.device_tokens where user_id = '00000000-0000-0000-0000-0000000008a2';
reset role;
select is((select count(*)::int from public.device_tokens where user_id = '00000000-0000-0000-0000-0000000008a2'), 1,
  'L3: RLS - cannot delete others'' tokens');

-- xoá auth.users cascade
delete from public.notifications_outbox where user_id = '00000000-0000-0000-0000-0000000008c1';
delete from auth.users where id = '00000000-0000-0000-0000-0000000008c1';
select is((select count(*)::int from public.device_tokens where user_id = '00000000-0000-0000-0000-0000000008c1'), 0,
  'L3: deleting auth user cascades device tokens');

select * from finish();
rollback;
