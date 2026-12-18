-- Bước A `catalogs` (docs/28 §2.7, §6.4 P28-01, P28-02, P28-10): seed trong migration, RLS chỉ hàng active, ghi bị chặn,
-- public_list_catalog chỉ cho service_role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000014a1', 'o14@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000014a1', 'photographer-t14', 'T14', 'v1', now());

-- Seed có sẵn từ migration (không phụ thuộc seed.sql)
select is((select count(*)::int from public.regions where active), 34, 'regions: 34 tỉnh/thành (NQ 202/2025/QH15)');
select is((select count(distinct admin_unit_version)::int from public.regions), 1, 'regions: một phiên bản đơn vị hành chính');
select ok(exists (select 1 from public.regions where slug = 'ho-chi-minh') and exists (select 1 from public.regions where slug = 'ha-noi'),
  'regions: có Hà Nội và TP. Hồ Chí Minh');
select ok(not exists (select 1 from public.regions where slug in ('ha-giang', 'binh-duong', 'kon-tum')), 'regions: không còn tỉnh cũ đã sáp nhập');
select cmp_ok((select count(*)::int from public.shoot_categories where active), '>=', 5, 'shoot_categories có seed');
select cmp_ok((select count(*)::int from public.style_tags where active), '>=', 3, 'style_tags có seed');

-- RLS bật trên cả ba bảng
select is((select count(*)::int from pg_class where oid in ('public.regions'::regclass, 'public.shoot_categories'::regclass,
  'public.style_tags'::regclass) and relrowsecurity), 3, 'RLS bật cho 3 bảng catalog');

-- P28-01: anon không chạm bảng, không execute
select ok(not has_table_privilege('anon', 'public.regions', 'select'), 'anon không select regions');
select ok(not has_table_privilege('anon', 'public.shoot_categories', 'select'), 'anon không select shoot_categories');
select ok(not has_table_privilege('anon', 'public.style_tags', 'select'), 'anon không select style_tags');
select ok(not has_function_privilege('anon', 'public.public_list_catalog()', 'execute'), 'anon không execute public_list_catalog');
-- P28-02: authenticated không execute public_*
select ok(not has_function_privilege('authenticated', 'public.public_list_catalog()', 'execute'),
  'authenticated không execute public_list_catalog');
select ok(has_function_privilege('service_role', 'public.public_list_catalog()', 'execute'),
  'service_role execute public_list_catalog');

-- P28-10: authenticated chỉ thấy hàng active; không ghi
update public.regions set active = false where slug = 'cao-bang';
update public.shoot_categories set active = false where slug = 'san-pham';
update public.style_tags set active = false where slug = 'co-dien';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000014a1","role":"authenticated"}', true);
select is((select count(*)::int from public.regions), 33, 'authenticated chỉ thấy regions active');
select is((select count(*)::int from public.regions where slug = 'cao-bang'), 0, 'region đã đóng không hiện');
select is((select count(*)::int from public.shoot_categories where slug = 'san-pham'), 0, 'category đã đóng không hiện');
select is((select count(*)::int from public.style_tags where slug = 'co-dien'), 0, 'style đã đóng không hiện');
select throws_ok($$update public.regions set name = 'x' where slug = 'ha-noi'$$, '42501', null, 'authenticated không update regions');
select throws_ok($$insert into public.shoot_categories (id, slug, name) values (99, 'x', 'x')$$, '42501', null,
  'authenticated không insert shoot_categories');
select throws_ok($$delete from public.style_tags$$, '42501', null, 'authenticated không delete style_tags');
reset role;

-- public_list_catalog: chỉ hàng active, đủ khoá
select is((select jsonb_array_length(public.public_list_catalog() -> 'regions')), 33, 'public_list_catalog: regions active');
select is((select (public.public_list_catalog() -> 'categories' -> 0 ->> 'iconKey') is not null), true,
  'public_list_catalog: category có iconKey');
select is((select count(*)::int from jsonb_array_elements(public.public_list_catalog() -> 'styles') s where s ->> 'slug' = 'co-dien'), 0,
  'public_list_catalog: style đã đóng không có');

select * from finish();
rollback;
