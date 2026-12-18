-- Bước C — duyệt hàng loạt (X25), avatar (thay ảnh cũ trong cùng transaction), dọn tệp (docs/28 §3.7), sắp xếp/sửa ảnh, system_purge.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000021a1', 'a21@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000021b1', 'op21@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000021a1', 'photographer-t21a', 'A', 'v1', now());
insert into public.operators (user_id, role) values ('00000000-0000-0000-0000-0000000021b1', 'moderator');
create function pg_temp.hex(n integer) returns text language sql immutable as $$ select lpad(to_hex(n), 64, '0') $$;
create function pg_temp.pub(p_id uuid) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values
    ('portfolio-public', p_id::text || '/w480.webp'), ('portfolio-public', p_id::text || '/w1080.webp'), ('portfolio-public', p_id::text || '/w1920.webp')
$$;
create function pg_temp.as_owner(p_id text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- ---------------------------------------------------------------- batch
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256) values
  ('21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000021a1', 'sample', 'pending_review', pg_temp.hex(1)),
  ('21000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000021a1', 'sample', 'pending_review', pg_temp.hex(2)),
  ('21000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000021a1', 'sample', 'pending_review', pg_temp.hex(3)),
  ('21000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000021a1', 'sample', 'pending_review', pg_temp.hex(4));
insert into public.moderation_items (subject_type, subject_id, owner_id, flags) values
  ('media', '21000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000021a1', '{}'),
  ('media', '21000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000021a1', '{HAS_PEOPLE}'),
  ('media', '21000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000021a1', '{}'),
  ('media', '21000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000021a1', '{}');
select pg_temp.pub('21000000-0000-0000-0000-000000000001');
select pg_temp.pub('21000000-0000-0000-0000-000000000002');   -- có cờ → bỏ qua; #3 thiếu bản sao công khai → lỗi; #4 đủ
select pg_temp.pub('21000000-0000-0000-0000-000000000004');

select throws_ok($$select public.admin_decide_media_batch('[]', 'approve', '00000000-0000-0000-0000-0000000021b1', 'x')$$, '22023', 'REASON_REQUIRED', 'batch: thiếu lý do');
select is(public.admin_decide_media_batch('[]', 'reject', '00000000-0000-0000-0000-0000000021b1', 'từ chối hàng loạt') ->> 'error', 'VALIDATION', 'batch: không có từ chối hàng loạt');
select is(public.admin_decide_media_batch((select jsonb_agg(jsonb_build_object('mediaId', g)) from generate_series(1, 51) g), 'approve', '00000000-0000-0000-0000-0000000021b1', 'duyệt lô lớn') ->> 'error',
  'VALIDATION', 'batch: ≤ 50 phần tử');
create temp table b as select public.admin_decide_media_batch(
  '[{"mediaId":"21000000-0000-0000-0000-000000000001"},{"mediaId":"21000000-0000-0000-0000-000000000002"},{"mediaId":"21000000-0000-0000-0000-000000000003"},{"mediaId":"21000000-0000-0000-0000-000000000004"},{"mediaId":"not-a-uuid"}]'::jsonb,
  'approve', '00000000-0000-0000-0000-0000000021b1', 'duyệt lô hàng ngày') as r;
select is((select r -> 'results' -> 0 ->> 'ok' from b), 'true', 'batch: #1 duyệt được');
select is((select r -> 'results' -> 1 ->> 'error' from b), 'NOT_ELIGIBLE', 'X25: ảnh có cờ HAS_PEOPLE bị bỏ qua');
select is((select r -> 'results' -> 2 ->> 'error' from b), 'NOT_ELIGIBLE', 'batch: thiếu bản sao công khai → lỗi riêng phần tử');
select is((select r -> 'results' -> 3 ->> 'ok' from b), 'true', 'batch: lỗi một phần tử không huỷ phần còn lại (#4 vẫn duyệt)');
select is((select r -> 'results' -> 4 ->> 'error' from b), 'INTERNAL', 'batch: phần tử rác → INTERNAL, lô vẫn tiếp tục');
select is((select string_agg(status, ',' order by id) from public.portfolio_media where id::text like '21000000%'), 'approved,pending_review,pending_review,approved',
  'batch: trạng thái cuối đúng');
select is((select count(*)::int from public.audit_log where action = 'media_approved' and actor_id = '00000000-0000-0000-0000-0000000021b1'), 2, 'batch: audit_log cho từng ảnh duyệt');

-- ---------------------------------------------------------------- avatar: ảnh mới duyệt thay ảnh cũ (không có khoảng trống)
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, reviewed_at) values
  ('21000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000021a1', 'avatar', 'approved', pg_temp.hex(11), now()),
  ('21000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000021a1', 'avatar', 'pending_review', pg_temp.hex(12), null);
select pg_temp.pub('21000000-0000-0000-0000-0000000000a2');
select pg_temp.as_owner('00000000-0000-0000-0000-0000000021a1');
select is(public.owner_set_avatar('21000000-0000-0000-0000-0000000000a2') -> 'codes', '["MEDIA_NOT_APPROVED"]'::jsonb, 'owner_set_avatar: ảnh chưa duyệt → NOT_ELIGIBLE');
select is((public.owner_set_avatar('21000000-0000-0000-0000-0000000000a1') ->> 'ok')::boolean, true, 'owner_set_avatar: ảnh đã duyệt');
reset role;
select is((select avatar_url from public.profiles where id = '00000000-0000-0000-0000-0000000021a1'), '21000000-0000-0000-0000-0000000000a1/w480.webp',
  'avatar_url suy diễn (đường dẫn, hợp ràng buộc path-only)');
select is(public.admin_decide_media('21000000-0000-0000-0000-0000000000a2', 'approve', null, null, '00000000-0000-0000-0000-0000000021b1', 'avatar mới') ->> 'status', 'approved', 'duyệt avatar mới');
select is((select status from public.portfolio_media where id = '21000000-0000-0000-0000-0000000000a1'), 'removed', 'avatar cũ → removed trong cùng transaction');
select is((select avatar_media_id from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000021a1'), '21000000-0000-0000-0000-0000000000a2'::uuid, 'avatar_media_id trỏ ảnh mới');
select is(public.public_get_profile('photographer-t21a') -> 'profile' -> 'avatar' ->> 'id', '21000000-0000-0000-0000-0000000000a2', 'public_get_profile.avatar = ảnh đã duyệt');

-- ---------------------------------------------------------------- sắp xếp / sửa
select pg_temp.as_owner('00000000-0000-0000-0000-0000000021a1');
select is((public.owner_reorder_media(array['21000000-0000-0000-0000-000000000004', '21000000-0000-0000-0000-000000000001']::uuid[]) ->> 'ok')::boolean, true, 'reorder');
select is((select string_agg(id::text, ',' order by sort_order) from public.portfolio_media where id in ('21000000-0000-0000-0000-000000000004', '21000000-0000-0000-0000-000000000001')),
  '21000000-0000-0000-0000-000000000004,21000000-0000-0000-0000-000000000001', 'sort_order theo thứ tự gửi');
select is((public.owner_update_media('21000000-0000-0000-0000-000000000001', 'Cưới biển', 1::smallint, 'Cô dâu chú rể') ->> 'ok')::boolean, true, 'owner_update_media');
select is(public.owner_update_media('21000000-0000-0000-0000-000000000001', 'xem www.abc.com', null, null) ->> 'detail', 'CONTENT_REJECTED', 'chú thích có URL bị từ chối');
reset role;

-- ---------------------------------------------------------------- dọn tệp (§3.7)
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, original_path, reviewed_at, created_at) values
  ('21000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000021a1', 'sample', 'rejected', pg_temp.hex(21),
   'o/f1/original.jpg', now() - interval '2 days', now() - interval '3 days'),
  ('21000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000021a1', 'sample', 'approved', pg_temp.hex(22), null, now() - interval '8 days', now() - interval '9 days'),
  ('21000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000021a1', 'sample', 'rejected', pg_temp.hex(23), null, now() - interval '31 days', now() - interval '32 days'),
  ('21000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000021a1', 'sample', 'uploading', pg_temp.hex(24), 'o/f4/original.jpg', null, now() - interval '25 hours'),
  ('21000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000021a1', 'sample', 'approved', pg_temp.hex(25), null, now() - interval '1 day', now() - interval '2 days');
create temp table gc as select public.system_list_media_gc(100) as r;
select ok((select r -> 'originals' @> '[{"id":"21000000-0000-0000-0000-0000000000f1"}]' from gc), 'gc: bản gốc còn sót > 24 giờ');
select ok((select r -> 'folders' @> '[{"id":"21000000-0000-0000-0000-0000000000f2"}]' from gc), 'gc: derived của ảnh approved > 7 ngày');
select ok((select r -> 'folders' @> '[{"id":"21000000-0000-0000-0000-0000000000f3"}]' from gc), 'gc: derived của ảnh rejected > 30 ngày');
select ok((select not (r -> 'folders' @> '[{"id":"21000000-0000-0000-0000-0000000000f5"}]') from gc), 'gc: ảnh approved mới duyệt chưa dọn');
select is((select status from public.portfolio_media where id = '21000000-0000-0000-0000-0000000000f4'), 'removed', 'gc: hàng uploading > 24 giờ → removed');
select is((select (public.system_complete_media_gc(jsonb_build_object('originals', jsonb_build_array('21000000-0000-0000-0000-0000000000f1'),
  'folders', jsonb_build_array('21000000-0000-0000-0000-0000000000f2'), 'evidence', '[]'::jsonb))) ->> 'folders'), '1', 'gc complete: ghi files_purged_at');
select is((select original_path from public.portfolio_media where id = '21000000-0000-0000-0000-0000000000f1'), null, 'gc complete: original_path = null');
select is((select count(*)::int from public.portfolio_media where id = '21000000-0000-0000-0000-0000000000f2' and files_purged_at is not null), 1, 'đã đánh dấu purged, không liệt kê lại');

-- system_purge dọn moderation_items đã quyết > 90 ngày, giữ khoá cũ
update public.moderation_items set status = 'decided', decided_at = now() - interval '91 days' where subject_id = '21000000-0000-0000-0000-000000000003';
select is((public.system_purge() ->> 'moderationItems')::int, 1, 'system_purge: dọn moderation_items > 90 ngày');
select ok(public.system_purge() ? 'rateLimits', 'system_purge: giữ khoá cũ');

select * from finish();
rollback;
