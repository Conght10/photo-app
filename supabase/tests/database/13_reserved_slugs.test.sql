-- Slug cấm có sẵn từ migration (không phụ thuộc seed) và owner_check_slug từ chối (BF-01, BF-12)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000013a1', 'o13@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000013a1', 'photographer-t13', 'T13', 'v1', now());

select ok(exists (select 1 from public.reserved_slugs where slug = 'api'), 'api is reserved');
select ok(exists (select 1 from public.reserved_slugs where slug = 'dieu-khoan'), 'dieu-khoan is reserved');
select ok(exists (select 1 from public.reserved_slugs where slug = 'xoa-tai-khoan'), 'xoa-tai-khoan is reserved');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000013a1","role":"authenticated"}', true);

select is((public.owner_check_slug('chinh-sach-rieng-tu') ->> 'available')::boolean, false,
  'owner_check_slug: static web path is not available');
select is((public.owner_check_slug('admin') ->> 'available')::boolean, false,
  'owner_check_slug: admin is not available');
select is((public.owner_check_slug('thu-nghiem-t13') ->> 'available')::boolean, true,
  'owner_check_slug: normal slug is available');

select * from finish();
rollback;
