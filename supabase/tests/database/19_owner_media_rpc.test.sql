-- Bước C — RPC phía thợ: tải ảnh (cờ, giới hạn D5, BR-61), cách ly giữa các thợ, Storage RLS, khu vực/thể loại
-- (docs/28 §6.4: P28-23, P28-24, P28-44, P28-07; BR-57, BR-61).
begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000019a1', 'a19@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000019a2', 'b19@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000019a3', 'c19@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at, status) values
  ('00000000-0000-0000-0000-0000000019a1', 'photographer-t19a', 'A', 'v1', now(), 'active'),
  ('00000000-0000-0000-0000-0000000019a2', 'photographer-t19b', 'B', 'v1', now(), 'active'),
  ('00000000-0000-0000-0000-0000000019a3', 'photographer-t19c', 'C', 'v1', now(), 'suspended');
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.hex(n integer) returns text language sql immutable as $$ select lpad(to_hex(n), 64, '0') $$;
create function pg_temp.as_owner(p_id text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- ---------------------------------------------------------------- cờ PHOTO_UPLOAD_ENABLED tắt mặc định (P28-58)
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(1)) ->> 'detail', 'FEATURE_DISABLED',
  'cờ tắt ⇒ FORBIDDEN/FEATURE_DISABLED');
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(1))), 'FORBIDDEN',
  'cờ tắt ⇒ mã FORBIDDEN');
reset role;
select is((select count(*)::int from public.portfolio_media), 0, 'cờ tắt: không tạo hàng nào');
update public.feature_flags set enabled = true where key = 'PHOTO_UPLOAD_ENABLED';

-- ---------------------------------------------------------------- validation (P28-23)
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a3');
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(2))), 'FORBIDDEN',
  'thợ suspended không tải ảnh được');
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select is(public.owner_create_media_upload('sample', null, 'image/gif', 500000, 2400, 1600, pg_temp.hex(3)) ->> 'detail', 'FILE_TYPE', 'mime lạ → VALIDATION/FILE_TYPE');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 10485761, 2400, 1600, pg_temp.hex(3)) ->> 'detail', 'FILE_TOO_LARGE', '> 10 MiB → FILE_TOO_LARGE');
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 10485761, 2400, 1600, pg_temp.hex(3))), 'VALIDATION', '> 10 MiB → VALIDATION');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 1199, 800, pg_temp.hex(3)) ->> 'detail', 'IMAGE_TOO_SMALL', 'cạnh dài < 1.200 → IMAGE_TOO_SMALL');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 6001, 800, pg_temp.hex(3)) ->> 'detail', 'FILE_TOO_LARGE', 'cạnh dài > 6.000 → bị từ chối');
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, 'XYZ')), 'VALIDATION', 'sha256 sai định dạng');
select is(pg_temp.err(public.owner_create_media_upload('video', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(3))), 'VALIDATION', 'kind lạ');
select is(pg_temp.err(public.owner_create_media_upload('avatar', 1::smallint, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(3))), 'VALIDATION', 'avatar không có thể loại');
-- BR-61: ảnh có người thiếu cam kết
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(4), true, false)), 'NOT_ELIGIBLE',
  'BR-61: có người thiếu cam kết → NOT_ELIGIBLE');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(4), true, false) -> 'codes', '["CONSENT_REQUIRED"]'::jsonb,
  'BR-61: codes = CONSENT_REQUIRED');
reset role;
select is((select count(*)::int from public.portfolio_media), 0, 'đầu vào sai/thiếu cam kết: không tạo hàng');

-- tạo thành công
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
create temp table up as select public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(10)) as r;
grant all on up to authenticated;
select is((select r ->> 'ok' from up), 'true', 'tạo upload hợp lệ');
select is((select r ->> 'path' from up),
  '00000000-0000-0000-0000-0000000019a1/' || (select r ->> 'mediaId' from up) || '/original.jpg', 'path = {owner}/{media}/original.jpg');
select is((select status from public.portfolio_media where id = (select (r ->> 'mediaId')::uuid from up)), 'uploading', 'hàng ở trạng thái uploading');
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(10))), 'ALREADY_EXISTS', 'sha256 trùng → ALREADY_EXISTS');
create temp table up2 as select public.owner_create_media_upload('sample', null, 'image/png', 500000, 2400, 1600, pg_temp.hex(11), true, true) as r;
grant all on up2 to authenticated;
select is((select has_people and subjects_consent and subjects_consent_at is not null from public.portfolio_media
            where id = (select (r ->> 'mediaId')::uuid from up2)), true, 'BR-61: ghi cam kết + thời điểm');

-- ---------------------------------------------------------------- cách ly giữa các thợ (P28-07, P28-23)
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a2');
select is((select count(*)::int from public.portfolio_media), 0, 'P28-07: thợ B không thấy ảnh của thợ A');
select is(pg_temp.err(public.owner_finalize_media_upload((select (r ->> 'mediaId')::uuid from up))), 'NOT_FOUND', 'P28-23: thợ B không finalize ảnh thợ A');
select is(pg_temp.err(public.owner_delete_media((select (r ->> 'mediaId')::uuid from up))), 'NOT_FOUND', 'thợ B không xoá ảnh thợ A');
select is(pg_temp.err(public.owner_set_cover((select (r ->> 'mediaId')::uuid from up))), 'NOT_FOUND', 'thợ B không đặt bìa bằng ảnh thợ A');
select is(pg_temp.err(public.owner_update_media((select (r ->> 'mediaId')::uuid from up), 'x', null, null)), 'NOT_FOUND', 'thợ B không sửa ảnh thợ A');
select is(pg_temp.err(public.owner_reorder_media(array[(select (r ->> 'mediaId')::uuid from up)])), 'VALIDATION', 'thợ B không sắp xếp ảnh thợ A');

-- ---------------------------------------------------------------- Storage RLS (P28-24)
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('portfolio-incoming', %L)$$, (select r ->> 'path' from up)),
  'thợ insert đúng đường dẫn gốc của hàng uploading');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('portfolio-incoming', %L)$$,
  '00000000-0000-0000-0000-0000000019a2/' || (select r ->> 'mediaId' from up) || '/original.jpg'),
  '42501', null, 'không insert vào thư mục thợ khác');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('portfolio-incoming', %L)$$,
  '00000000-0000-0000-0000-0000000019a1/' || (select r ->> 'mediaId' from up) || '/derived/w480.webp'),
  '42501', null, 'không tự ghi derived (chỉ service_role)');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('portfolio-incoming', %L)$$,
  '00000000-0000-0000-0000-0000000019a1/00000000-0000-0000-0000-00000000ffff/original.jpg'),
  '42501', null, 'không insert khi không có hàng uploading tương ứng');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('portfolio-public', %L)$$, (select r ->> 'mediaId' from up) || '/w480.webp'),
  '42501', null, 'không ghi vào portfolio-public');
select is((select count(*)::int from storage.objects where bucket_id = 'portfolio-incoming'), 1, 'thợ đọc được tệp trong thư mục của mình');
select throws_ok($$delete from storage.objects where bucket_id = 'portfolio-incoming'$$, '42501', null, 'không xoá được tệp (Storage chặn xoá trực tiếp, không policy delete)');
select is((select count(*)::int from storage.objects where bucket_id = 'portfolio-incoming'), 1, 'tệp vẫn còn sau lệnh xoá');
reset role;
insert into storage.objects (bucket_id, name) values ('portfolio-incoming', '00000000-0000-0000-0000-0000000019a2/x/original.jpg');
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select is((select count(*)::int from storage.objects where bucket_id = 'portfolio-incoming'), 1, 'không đọc được tệp thư mục thợ khác');
reset role;

-- ---------------------------------------------------------------- finalize
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select is(public.owner_finalize_media_upload((select (r ->> 'mediaId')::uuid from up2)) ->> 'detail', 'FILE_MISSING', 'finalize khi chưa có tệp → NOT_FOUND/FILE_MISSING');
select is((public.owner_finalize_media_upload((select (r ->> 'mediaId')::uuid from up)) ->> 'ok')::boolean, true, 'finalize khi đã có tệp');
select is((select status from public.portfolio_media where id = (select (r ->> 'mediaId')::uuid from up)), 'processing', 'finalize → processing');
select is(pg_temp.err(public.owner_finalize_media_upload((select (r ->> 'mediaId')::uuid from up))), 'INVALID_TRANSITION', 'finalize lần hai → INVALID_TRANSITION');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('portfolio-incoming', %L)$$, (select r ->> 'path' from up) || 'x'),
  '42501', null, 'hết uploading: không ghi thêm');
reset role;

-- ---------------------------------------------------------------- giới hạn 60 ảnh mẫu (D5) và 30 lượt/ngày
insert into public.portfolio_media (owner_id, kind, status, content_sha256)
  select '00000000-0000-0000-0000-0000000019a2', 'sample', 'approved', lpad(to_hex(1000 + g), 64, '0') from generate_series(1, 60) g;
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a2');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(2000)) ->> 'detail', 'MAX_SAMPLES',
  'P28-23: ảnh thứ 61 → LIMIT_REACHED (MAX_SAMPLES)');
select is(pg_temp.err(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(2000))), 'LIMIT_REACHED', 'mã LIMIT_REACHED');
select is((public.owner_create_media_upload('avatar', null, 'image/jpeg', 500000, 600, 600, pg_temp.hex(2001)) ->> 'ok')::boolean, true,
  'avatar không tính vào trần 60 ảnh mẫu (avatar ≥ 480 px)');
reset role;
update public.rate_limits set count = 30 where key = 'mup:00000000-0000-0000-0000-0000000019a1';
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select is(public.owner_create_media_upload('sample', null, 'image/jpeg', 500000, 2400, 1600, pg_temp.hex(3000)) ->> 'detail', 'DAILY_UPLOADS',
  'P28-23: > 30 lượt/ngày → LIMIT_REACHED (DAILY_UPLOADS)');
reset role;

-- ---------------------------------------------------------------- khu vực / thể loại (P28-44)
select pg_temp.as_owner('00000000-0000-0000-0000-0000000019a1');
select is(pg_temp.err(public.owner_set_regions(array[1, 2, 3, 4, 5, 6]::smallint[], 1::smallint)), 'LIMIT_REACHED', '6 khu vực → LIMIT_REACHED');
select is(pg_temp.err(public.owner_set_regions(array[1, 2]::smallint[], 3::smallint)), 'VALIDATION', 'primary ngoài danh sách → VALIDATION');
select is(pg_temp.err(public.owner_set_regions(array[]::smallint[], 1::smallint)), 'VALIDATION', 'rỗng → VALIDATION');
select is(pg_temp.err(public.owner_set_regions(array[1, 1]::smallint[], 1::smallint)), 'VALIDATION', 'trùng → VALIDATION');
select is((public.owner_set_regions(array[1, 2, 3, 4, 5]::smallint[], 2::smallint) ->> 'ok')::boolean, true, '5 khu vực hợp lệ');
select is((select count(*)::int from public.photographer_regions where is_primary), 1, 'đúng 1 is_primary');
select is(pg_temp.err(public.owner_set_categories(array[1, 2, 3, 4, 5]::smallint[])), 'LIMIT_REACHED', '5 thể loại → LIMIT_REACHED');
select is((public.owner_set_categories(array[1, 2]::smallint[]) ->> 'ok')::boolean, true, '2 thể loại hợp lệ');
select is(pg_temp.err(public.owner_update_public_profile('x', array['a', 'b', 'c', 'd'], null)), 'VALIDATION', '> 3 phong cách → VALIDATION');
select is(pg_temp.err(public.owner_update_public_profile('x', array['khong-ton-tai'], null)), 'VALIDATION', 'phong cách không có trong danh mục → VALIDATION');
select is(public.owner_update_public_profile(repeat('a', 81), '{}', null) ->> 'error', 'VALIDATION', 'tagline > 80 → VALIDATION');
select is(public.owner_update_public_profile('gọi 0912345678', '{}', null) ->> 'detail', 'CONTENT_REJECTED', 'tagline có SĐT → CONTENT_REJECTED');
select is((public.owner_update_public_profile('Chụp cưới', (select array_agg(slug) from (select slug from public.style_tags where active limit 2) s), 5::smallint) ->> 'ok')::boolean,
  true, 'cập nhật hồ sơ công khai');
select is(jsonb_typeof(public.owner_update_public_profile('Chụp cưới', '{}', null) -> 'blockedReasons'), 'array', 'trả blockedReasons[]');
reset role;

select * from finish();
rollback;
