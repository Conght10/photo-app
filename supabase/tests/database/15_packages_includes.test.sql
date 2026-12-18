-- Bước B `packages_includes` (docs/28 §2.5; F-T04): cột nullable tương thích gói cũ, check, trigger extras/category,
-- RLS giữ nguyên, public_get_profile chỉ thêm khoá `includes`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000015a1', 'a15@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000015a2', 'b15@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000015a1', 'photographer-t15a', 'T15A', 'v1', now()),
  ('00000000-0000-0000-0000-0000000015a2', 'photographer-t15b', 'T15B', 'v1', now());

-- Gói cũ (không cột mới) vẫn hợp lệ
insert into public.packages (id, owner_id, name, price_vnd, duration_min) values
  ('00000000-0000-0000-0000-0000000015c1', '00000000-0000-0000-0000-0000000015a1', 'Gói cũ', 1000000, 60);
select is((select inclusions_complete from public.packages where id = '00000000-0000-0000-0000-0000000015c1'), false,
  'gói cũ: inclusions_complete = false');
select is((select extras from public.packages where id = '00000000-0000-0000-0000-0000000015c1'), '{}'::text[],
  'gói cũ: extras mặc định rỗng');

-- inclusions_complete cần đủ 4 trường
update public.packages set category_id = 1, photo_count = 30, location_count = 1
 where id = '00000000-0000-0000-0000-0000000015c1';
select is((select inclusions_complete from public.packages where id = '00000000-0000-0000-0000-0000000015c1'), false,
  'thiếu delivery_days: chưa đủ');
update public.packages set delivery_days = 0 where id = '00000000-0000-0000-0000-0000000015c1';
select is((select inclusions_complete from public.packages where id = '00000000-0000-0000-0000-0000000015c1'), true,
  'đủ 4 trường (delivery_days = 0 hợp lệ): inclusions_complete');

-- check constraint
select throws_ok($$update public.packages set photo_count = 0 where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', null,
  'photo_count = 0 bị chặn (từ 1)');
select throws_ok($$update public.packages set photo_count = 2001 where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', null,
  'photo_count > 2000 bị chặn');
select throws_ok($$update public.packages set location_count = 11 where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', null,
  'location_count > 10 bị chặn');
select throws_ok($$update public.packages set delivery_days = 181 where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', null,
  'delivery_days > 180 bị chặn');
select throws_ok($$update public.packages set extras = array['1','2','3','4','5','6','7','8','9']
  where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', null, 'extras > 8 mục bị chặn');

-- trigger extras / category
select lives_ok($$update public.packages set extras = array['Tặng 1 ảnh in 20x30', 'Trang phục 2 bộ']
  where id = '00000000-0000-0000-0000-0000000015c1'$$, 'extras hợp lệ');
select throws_ok($$update public.packages set extras = array[repeat('a', 61)] where id = '00000000-0000-0000-0000-0000000015c1'$$,
  '23514', 'EXTRAS_INVALID', 'extras > 60 ký tự → EXTRAS_INVALID');
select throws_ok($$update public.packages set extras = array['   '] where id = '00000000-0000-0000-0000-0000000015c1'$$,
  '23514', 'EXTRAS_INVALID', 'extras rỗng → EXTRAS_INVALID');
select throws_ok($$update public.packages set extras = array['Xem thêm tại www.example.com']
  where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', 'CONTENT_REJECTED', 'extras có đường dẫn → CONTENT_REJECTED');
select throws_ok($$update public.packages set extras = array['Gọi 0901 234 567']
  where id = '00000000-0000-0000-0000-0000000015c1'$$, '23514', 'CONTENT_REJECTED', 'extras có SĐT → CONTENT_REJECTED');

update public.shoot_categories set active = false where id = 2;
select throws_ok($$update public.packages set category_id = 2 where id = '00000000-0000-0000-0000-0000000015c1'$$,
  '23514', 'CATEGORY_INACTIVE', 'đổi sang thể loại đã đóng → CATEGORY_INACTIVE');
select throws_ok($$insert into public.packages (owner_id, name, price_vnd, duration_min, category_id)
  values ('00000000-0000-0000-0000-0000000015a1', 'X', 1000, 60, 2)$$, '23514', 'CATEGORY_INACTIVE',
  'tạo gói với thể loại đã đóng → CATEGORY_INACTIVE');
select throws_ok($$update public.packages set category_id = 999 where id = '00000000-0000-0000-0000-0000000015c1'$$,
  '23514', 'CATEGORY_INACTIVE', 'thể loại không tồn tại coi như không dùng được');

-- Gói đã gán thể loại rồi bị đóng vẫn sửa được cột khác
update public.shoot_categories set active = true where id = 2;
update public.packages set category_id = 2 where id = '00000000-0000-0000-0000-0000000015c1';
update public.shoot_categories set active = false where id = 2;
select lives_ok($$update public.packages set name = 'Đổi tên' where id = '00000000-0000-0000-0000-0000000015c1'$$,
  'thể loại bị đóng sau đó: vẫn sửa được cột khác');
update public.shoot_categories set active = true where id = 2;

-- RLS: thợ sửa cột mới của gói mình, không đụng gói thợ khác
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000015a1","role":"authenticated"}', true);
select lives_ok($$update public.packages set photo_count = 40, extras = array['Tặng ảnh in'] where id = '00000000-0000-0000-0000-0000000015c1'$$,
  'thợ sửa cột "gồm gì" của gói mình qua RLS');
select is((select photo_count::int from public.packages where id = '00000000-0000-0000-0000-0000000015c1'), 40, 'giá trị đã ghi');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000015a2","role":"authenticated"}', true);
update public.packages set photo_count = 99 where id = '00000000-0000-0000-0000-0000000015c1';
reset role;
select is((select photo_count::int from public.packages where id = '00000000-0000-0000-0000-0000000015c1'), 40,
  'thợ khác không sửa được gói (RLS)');

-- public_get_profile: khoá cũ nguyên, thêm includes (bỏ null/rỗng)
insert into public.packages (id, owner_id, name, price_vnd, duration_min, sort_order) values
  ('00000000-0000-0000-0000-0000000015c2', '00000000-0000-0000-0000-0000000015a1', 'Gói trơn', 500000, 30, 5);
select is((select p -> 'includes' from jsonb_array_elements(public.public_get_profile('photographer-t15a') -> 'packages') p
            where p ->> 'name' = 'Gói trơn'), '{}'::jsonb, 'gói chưa ghi: includes = {}');
select is((select p -> 'includes' from jsonb_array_elements(public.public_get_profile('photographer-t15a') -> 'packages') p
            where p ->> 'name' = 'Đổi tên'),
  '{"photoCount":40,"locationCount":1,"deliveryDays":0,"categoryId":2,"extras":["Tặng ảnh in"]}'::jsonb, 'includes đủ khoá, bỏ null');
select ok((select p ?& array['id', 'name', 'description', 'priceVnd', 'durationMin', 'depositPercent', 'depositVnd', 'includes']
             from jsonb_array_elements(public.public_get_profile('photographer-t15a') -> 'packages') p limit 1),
  'khoá cũ giữ nguyên, chỉ thêm includes');
select ok(exists (select 1 from pg_indexes where indexname = 'packages_owner_price'), 'có chỉ mục packages_owner_price');

select * from finish();
rollback;
