-- BF-01 / BF-12: owner_check_slug
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-00000000000a', 'photographer-a', 'A', 'v1', now());
insert into public.slug_history (old_slug, owner_id) values
  ('old-a', '00000000-0000-0000-0000-00000000000a');
insert into public.reserved_slugs values ('admin') on conflict do nothing;

select ok(not has_function_privilege('anon', 'public.owner_check_slug(text)', 'execute'),
  'anon cannot check slugs');

set local role authenticated;
-- thợ B chưa có hồ sơ (đang ở bước 1/3)
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((public.owner_check_slug('free-slug') ->> 'available')::boolean, true, 'unused slug is available');
select is((public.owner_check_slug('photographer-a') ->> 'available')::boolean, false, 'slug of another owner is taken');
select is((public.owner_check_slug('admin') ->> 'available')::boolean, false, 'reserved slug is unavailable');
select is((public.owner_check_slug('old-a') ->> 'available')::boolean, false, 'recently released slug is held 90 days');
select is(public.owner_check_slug('Bad Slug') ->> 'error', 'VALIDATION', 'invalid format rejected');

-- thợ A: slug của chính mình (và slug cũ của mình) vẫn "trống" với chính mình
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((public.owner_check_slug('photographer-a') ->> 'available')::boolean, true, 'own slug counts as available');
select is((public.owner_check_slug('old-a') ->> 'available')::boolean, true, 'own released slug can be reclaimed');

select * from finish();
rollback;
