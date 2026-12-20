-- Bước C2 `avatar_url_lockdown` (docs/28 §2.16; P28-43; A7).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-0000000035a1', 'o@t35.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000035a1', 'photographer-t35', 'T35', 'v1', now());
insert into public.portfolio_media (id, owner_id, kind, status, width, height) values
  ('00000000-0000-0000-0000-0000000035b1', '00000000-0000-0000-0000-0000000035a1', 'avatar', 'approved', 800, 800);

select is(has_column_privilege('authenticated', 'public.profiles', 'avatar_url', 'update'), false, 'P28-43 authenticated has no UPDATE on profiles.avatar_url');
select is(has_column_privilege('authenticated', 'public.profiles', 'display_name', 'update'), true, 'other profile columns stay writable (display_name)');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000035a1","role":"authenticated"}', true);
select throws_ok($$update public.profiles set avatar_url = '00000000-0000-0000-0000-0000000035b1/w480.webp'$$, '42501', null,
  'P28-43 direct avatar_url update rejected');
select lives_ok($$update public.profiles set display_name = 'T35 mới'$$, 'display_name update still allowed');
select is((public.owner_set_avatar('00000000-0000-0000-0000-0000000035b1') ->> 'ok')::boolean, true, 'owner_set_avatar (DEFINER) derives avatar_url');
reset role;
select is((select avatar_url from public.profiles where id = '00000000-0000-0000-0000-0000000035a1'),
  '00000000-0000-0000-0000-0000000035b1/w480.webp', 'avatar_url = approved avatar path');

select * from finish();
rollback;
