-- P3 web vận hành (ADR-024): operators bootstrap/revoke, chi tiết + xem trước ảnh có audit, danh mục, nhật ký.
begin;
create extension if not exists pgtap with schema extensions;
select plan(77);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000022a1', 'owner22@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000022b1', 'admin22@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000022b2', 'mod22@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000022b3', 'nobody22@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000022a1', 'photographer-t22', 'Thợ T22', 'v1', now());
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;

-- ---------------------------------------------------------------- phân quyền hàm
select ok(not has_function_privilege('anon', 'public.admin_add_operator(uuid, text, uuid, text)', 'execute'), 'anon: admin_add_operator bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_add_operator(uuid, text, uuid, text)', 'execute'), 'authenticated: admin_add_operator bị chặn');
select ok(has_function_privilege('service_role', 'public.admin_add_operator(uuid, text, uuid, text)', 'execute'), 'service_role: admin_add_operator được phép');
select ok(not has_function_privilege('authenticated', 'public.admin_revoke_operator(uuid, uuid, text)', 'execute'), 'authenticated: admin_revoke_operator bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_get_operator_role(uuid)', 'execute'), 'authenticated: admin_get_operator_role bị chặn');
select ok(not has_function_privilege('anon', 'public.admin_get_media_review(uuid, uuid)', 'execute'), 'anon: admin_get_media_review bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_issue_media_preview(uuid, uuid)', 'execute'), 'authenticated: admin_issue_media_preview bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_list_catalog(text, boolean, uuid)', 'execute'), 'authenticated: admin_list_catalog bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_upsert_category(smallint, text, text, text, smallint, boolean, text, uuid)', 'execute'), 'authenticated: admin_upsert_category bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_upsert_style_tag(smallint, text, text, smallint, boolean, text, uuid)', 'execute'), 'authenticated: admin_upsert_style_tag bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_upsert_region(smallint, text, text, text, text, smallint, boolean, text, uuid)', 'execute'), 'authenticated: admin_upsert_region bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_list_audit(jsonb, bigint, integer, uuid)', 'execute'), 'authenticated: admin_list_audit bị chặn');
select ok(has_function_privilege('service_role', 'public.admin_list_audit(jsonb, bigint, integer, uuid)', 'execute'), 'service_role: admin_list_audit được phép');

-- ---------------------------------------------------------------- bootstrap người đầu tiên
select is(public.admin_get_operator_role('00000000-0000-0000-0000-0000000022b1'), null, 'chưa là operator ⇒ role null');
select throws_ok($$select public.admin_add_operator('00000000-0000-0000-0000-0000000022b1', 'admin', null, 'x')$$, '22023', 'REASON_REQUIRED',
  'bootstrap: thiếu lý do');
select throws_ok($$select public.admin_add_operator('00000000-0000-0000-0000-0000000022b1', 'moderator', null, 'bootstrap đầu tiên')$$, '42501', 'OPERATOR_REQUIRED',
  'bootstrap: p_actor null chỉ cho role admin');
select is(pg_temp.err(public.admin_add_operator('00000000-0000-0000-0000-0000000022b1', 'superuser', null, 'bootstrap đầu tiên')), 'VALIDATION', 'role lạ ⇒ VALIDATION');
select is(pg_temp.err(public.admin_add_operator('00000000-0000-0000-0000-0000000022ff', 'admin', null, 'bootstrap đầu tiên')), 'NOT_FOUND', 'user không tồn tại ⇒ NOT_FOUND');
select is((public.admin_add_operator('00000000-0000-0000-0000-0000000022b1', 'admin', null, 'bootstrap đầu tiên') ->> 'ok')::boolean, true, 'bootstrap admin đầu tiên (p_actor null)');
select is(public.admin_get_operator_role('00000000-0000-0000-0000-0000000022b1'), 'admin', 'role = admin sau bootstrap');
select is((select actor || ':' || coalesce(actor_id::text, 'NULL') from public.audit_log where action = 'operator_added' order by id desc limit 1), 'system:NULL',
  'audit bootstrap: actor system, actor_id null');
select throws_ok($$select public.admin_add_operator('00000000-0000-0000-0000-0000000022b2', 'admin', null, 'bootstrap lần hai')$$, '42501', 'OPERATOR_REQUIRED',
  'p_actor null bị từ chối khi đã có operator');

-- ---------------------------------------------------------------- thêm / đổi vai trò / thu hồi
select throws_ok($$select public.admin_add_operator('00000000-0000-0000-0000-0000000022b2', 'moderator', '00000000-0000-0000-0000-0000000022b3', 'thêm mod')$$, '42501', 'OPERATOR_REQUIRED',
  'actor không phải operator bị từ chối');
select is((public.admin_add_operator('00000000-0000-0000-0000-0000000022b2', 'moderator', '00000000-0000-0000-0000-0000000022b1', 'thêm mod mới') ->> 'ok')::boolean, true, 'admin thêm moderator');
select is((select actor || ':' || actor_id::text from public.audit_log where action = 'operator_added' order by id desc limit 1),
  'operator:00000000-0000-0000-0000-0000000022b1', 'audit: actor operator + actor_id');
select throws_ok($$select public.admin_add_operator('00000000-0000-0000-0000-0000000022b3', 'moderator', '00000000-0000-0000-0000-0000000022b2', 'mod không được thêm')$$, '42501', 'OPERATOR_REQUIRED',
  'moderator không được thêm operator');
select is(pg_temp.err(public.admin_add_operator('00000000-0000-0000-0000-0000000022b2', 'moderator', '00000000-0000-0000-0000-0000000022b1', 'thêm lại cùng vai trò')), 'ALREADY_EXISTS',
  'thêm lại cùng vai trò ⇒ ALREADY_EXISTS');
select is((public.admin_add_operator('00000000-0000-0000-0000-0000000022b2', 'admin', '00000000-0000-0000-0000-0000000022b1', 'nâng lên admin') ->> 'ok')::boolean, true, 'đổi vai trò');
select ok(exists (select 1 from public.audit_log where action = 'operator_role_changed'), 'audit operator_role_changed');
select is((public.admin_revoke_operator('00000000-0000-0000-0000-0000000022b2', '00000000-0000-0000-0000-0000000022b1', 'thu hồi mod') ->> 'ok')::boolean, true, 'admin thu hồi operator');
select is(public.admin_get_operator_role('00000000-0000-0000-0000-0000000022b2'), null, 'đã thu hồi ⇒ role null');
select ok(exists (select 1 from public.audit_log where action = 'operator_revoked' and actor_id = '00000000-0000-0000-0000-0000000022b1'), 'audit operator_revoked');
select throws_ok($$select public.admin_get_media_review(gen_random_uuid(), '00000000-0000-0000-0000-0000000022b2')$$, '42501', 'OPERATOR_REQUIRED',
  'operator đã thu hồi không dùng được admin_*');
select is(pg_temp.err(public.admin_revoke_operator('00000000-0000-0000-0000-0000000022b1', '00000000-0000-0000-0000-0000000022b1', 'tự thu hồi admin cuối')), 'FORBIDDEN',
  'không thu hồi admin cuối cùng');
select throws_ok($$select public.admin_revoke_operator('00000000-0000-0000-0000-0000000022b1', '00000000-0000-0000-0000-0000000022b3', 'không phải operator')$$, '42501', 'OPERATOR_REQUIRED',
  'revoke: actor không phải operator');
select is(pg_temp.err(public.admin_revoke_operator('00000000-0000-0000-0000-0000000022b2', '00000000-0000-0000-0000-0000000022b1', 'thu hồi lại')), 'NOT_FOUND',
  'revoke người đã thu hồi ⇒ NOT_FOUND');
select is((public.admin_add_operator('00000000-0000-0000-0000-0000000022b2', 'moderator', '00000000-0000-0000-0000-0000000022b1', 'khôi phục lại mod') ->> 'ok')::boolean, true,
  'khôi phục operator đã thu hồi');
select is(public.admin_get_operator_role('00000000-0000-0000-0000-0000000022b2'), 'moderator', 'khôi phục ⇒ moderator');
select throws_ok($$select public.admin_revoke_operator('00000000-0000-0000-0000-0000000022b1', '00000000-0000-0000-0000-0000000022b2', 'mod thu hồi admin')$$, '42501', 'OPERATOR_REQUIRED',
  'moderator không được thu hồi');

-- ---------------------------------------------------------------- chi tiết + xem trước ảnh
insert into public.portfolio_media (id, owner_id, kind, status, original_path, mime, bytes, width, height, content_sha256) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022a1', 'sample', 'pending_review', null, 'image/jpeg', 1000, 2400, 1600, repeat('a', 64)),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000022a1', 'sample', 'removed', null, 'image/jpeg', 1000, 2400, 1600, repeat('b', 64)),
  ('22000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000022a1', 'sample', 'processing', null, 'image/jpeg', 1000, 2400, 1600, repeat('c', 64));

insert into public.moderation_items (subject_type, subject_id, owner_id, flags, priority) values
  ('media', '22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022a1', array['DUP_OTHER_OWNER'], 1);

select throws_ok($$select public.admin_get_media_review('22000000-0000-0000-0000-000000000001', null)$$, '42501', 'OPERATOR_REQUIRED', 'get_media_review: thiếu actor');
select throws_ok($$select public.admin_get_media_review('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022b3')$$, '42501', 'OPERATOR_REQUIRED',
  'get_media_review: không phải operator');
select is(public.admin_get_media_review('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022b2') #>> '{owner,displayName}', 'Thợ T22',
  'get_media_review: tên thợ');
select is(public.admin_get_media_review('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022b2') #>> '{item,flags,0}', 'DUP_OTHER_OWNER',
  'get_media_review: cờ DUP_OTHER_OWNER');
select is(public.admin_get_media_review('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022b2')::text !~ '(phone|bank|\+84)', true,
  'get_media_review: không có SĐT/ngân hàng');
select is(pg_temp.err(public.admin_get_media_review('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000022b2')), 'NOT_FOUND', 'ảnh removed ⇒ NOT_FOUND');
select is(pg_temp.err(public.admin_issue_media_preview('22000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000022b2')), 'NOT_FOUND', 'preview ảnh processing ⇒ NOT_FOUND');
select throws_ok($$select public.admin_issue_media_preview('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022b3')$$, '42501', 'OPERATOR_REQUIRED',
  'preview: không phải operator');
select is(public.admin_issue_media_preview('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000022b2') ->> 'path',
  '00000000-0000-0000-0000-0000000022a1/22000000-0000-0000-0000-000000000001/derived/w1920.webp', 'preview: đường dẫn w1920');
select is((select count(*)::int from public.audit_log where action = 'media_preview_viewed' and actor_id = '00000000-0000-0000-0000-0000000022b2'), 1,
  'preview: ghi audit media_preview_viewed');
select is((select data::text from public.audit_log where action = 'media_preview_viewed' order by id desc limit 1),
  '{"mediaId": "22000000-0000-0000-0000-000000000001"}', 'preview: audit chỉ chứa mediaId');

-- ---------------------------------------------------------------- khiếu nại: tra đối tượng
select ok(not has_function_privilege('authenticated', 'public.admin_get_appeal_subject(bigint, uuid)', 'execute'), 'authenticated: admin_get_appeal_subject bị chặn');
select ok(has_function_privilege('service_role', 'public.admin_get_appeal_subject(bigint, uuid)', 'execute'), 'service_role: admin_get_appeal_subject được phép');
select throws_ok($$select public.admin_get_appeal_subject(1, '00000000-0000-0000-0000-0000000022b3')$$, '42501', 'OPERATOR_REQUIRED', 'appeal_subject: không phải operator');
select is(pg_temp.err(public.admin_get_appeal_subject(-1, '00000000-0000-0000-0000-0000000022b2')), 'NOT_FOUND', 'appeal_subject: không tồn tại');
insert into public.portfolio_media (id, owner_id, kind, status, reject_code, reviewed_at, content_sha256) values
  ('22000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000022a1', 'sample', 'rejected', 'P05', now(), repeat('d', 64));
insert into public.moderation_appeals (subject_type, media_id, appellant_id, appellant_role, body) values
  ('media', '22000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000022a1', 'owner', 'Xin xem lại');
select is(public.admin_get_appeal_subject((select id from public.moderation_appeals where appellant_id = '00000000-0000-0000-0000-0000000022a1'), '00000000-0000-0000-0000-0000000022b2') ->> 'ownerId', '00000000-0000-0000-0000-0000000022a1', 'appeal_subject: trả ownerId + mediaId');

-- ---------------------------------------------------------------- danh mục
select is(pg_temp.err(public.admin_list_catalog('bogus', true, '00000000-0000-0000-0000-0000000022b2')), 'VALIDATION', 'list_catalog: kind sai');
select ok(jsonb_array_length(public.admin_list_catalog('regions', true, '00000000-0000-0000-0000-0000000022b2') -> 'items') >= 34, 'list_catalog: regions');
select throws_ok($$select public.admin_list_catalog('styles', true, null)$$, '42501', 'OPERATOR_REQUIRED', 'list_catalog: thiếu actor');
select throws_ok($$select public.admin_upsert_category(null, 'wedding-x', 'Cưới X', null, 99::smallint, true, 'thêm', '00000000-0000-0000-0000-0000000022b3')$$, '42501', 'OPERATOR_REQUIRED',
  'upsert_category: không phải operator');
select throws_ok($$select public.admin_upsert_category(null, 'wedding-x', 'Cưới X', null, 99::smallint, true, 'ok', '00000000-0000-0000-0000-0000000022b2')$$, '22023', 'REASON_REQUIRED',
  'upsert_category: lý do quá ngắn');
select is(pg_temp.err(public.admin_upsert_category(null, 'Bad Slug', 'X', null, 99::smallint, true, 'thêm thể loại', '00000000-0000-0000-0000-0000000022b2')), 'VALIDATION', 'upsert_category: slug sai');
select is((public.admin_upsert_category(null, 'wedding-x', 'Cưới X', null, 99::smallint, true, 'thêm thể loại thử', '00000000-0000-0000-0000-0000000022b2') ->> 'ok')::boolean, true,
  'upsert_category: thêm mới');
select is(pg_temp.err(public.admin_upsert_category(null, 'wedding-x', 'Trùng', null, 99::smallint, true, 'thêm trùng slug', '00000000-0000-0000-0000-0000000022b2')), 'ALREADY_EXISTS', 'upsert_category: trùng slug');
select is((public.admin_upsert_category((select id from public.shoot_categories where slug = 'wedding-x'), 'wedding-x', 'Cưới X', null, 99::smallint, false, 'tắt thể loại', '00000000-0000-0000-0000-0000000022b2') ->> 'ok')::boolean, true,
  'upsert_category: tắt (active=false), không xoá cứng');
select is((select active from public.shoot_categories where slug = 'wedding-x'), false, 'category đã active=false');
select is(pg_temp.err(public.admin_upsert_category(32000::smallint, 'zz', 'Z', null, 1::smallint, true, 'sửa không tồn tại', '00000000-0000-0000-0000-0000000022b2')), 'NOT_FOUND', 'upsert_category: id không tồn tại');
select is((public.admin_upsert_style_tag(null, 'tone-x', 'Tông X', 90::smallint, true, 'thêm phong cách', '00000000-0000-0000-0000-0000000022b2') ->> 'ok')::boolean, true, 'upsert_style_tag: thêm');
select is((public.admin_upsert_region(null, 'NQ202-99', 'tinh-x', 'Tỉnh X', '2025', 99::smallint, true, 'thêm khu vực', '00000000-0000-0000-0000-0000000022b2') ->> 'ok')::boolean, true, 'upsert_region: thêm');
select is((select count(*)::int from public.audit_log where action = 'catalog_upserted'), 4, 'audit catalog_upserted cho mỗi lần ghi thành công');

-- ---------------------------------------------------------------- nhật ký
select throws_ok($$select public.admin_list_audit('{}'::jsonb, null, 10, null)$$, '42501', 'OPERATOR_REQUIRED', 'list_audit: thiếu actor');
select is(pg_temp.err(public.admin_list_audit('{"actorId":"not-a-uuid"}'::jsonb, null, 10, '00000000-0000-0000-0000-0000000022b2')), 'VALIDATION', 'list_audit: actorId sai');
select is(pg_temp.err(public.admin_list_audit('{"action":"DROP TABLE"}'::jsonb, null, 10, '00000000-0000-0000-0000-0000000022b2')), 'VALIDATION', 'list_audit: action sai định dạng');
select is(jsonb_array_length(public.admin_list_audit('{"action":"catalog_upserted"}'::jsonb, null, 50, '00000000-0000-0000-0000-0000000022b2') -> 'items'), 4, 'list_audit: lọc theo action');
select is(jsonb_array_length(public.admin_list_audit('{"actorId":"00000000-0000-0000-0000-0000000022b1"}'::jsonb, null, 50, '00000000-0000-0000-0000-0000000022b2') -> 'items'), 4,
  'list_audit: lọc theo actorId');
select is((public.admin_list_audit('{}'::jsonb, null, 3, '00000000-0000-0000-0000-0000000022b2') -> 'items' -> 0 ->> 'id')::bigint >
  (public.admin_list_audit('{}'::jsonb, null, 3, '00000000-0000-0000-0000-0000000022b2') -> 'items' -> 2 ->> 'id')::bigint, true, 'list_audit: mới nhất trước');
select is(jsonb_array_length(public.admin_list_audit('{}'::jsonb, (public.admin_list_audit('{}'::jsonb, null, 3, '00000000-0000-0000-0000-0000000022b2') ->> 'nextCursor')::bigint, 3,
  '00000000-0000-0000-0000-0000000022b2') -> 'items'), 3, 'list_audit: trang sau theo nextCursor');
select is(jsonb_array_length(public.admin_list_audit('{"to":"2000-01-01T00:00:00Z"}'::jsonb, null, 50, '00000000-0000-0000-0000-0000000022b2') -> 'items'), 0, 'list_audit: lọc theo ngày');

select * from finish();
rollback;
