-- P5 tồn đọng (migration 28–30): rating công khai (docs/28 §2.6, §2.11; BR-67), admin_* bắt buộc p_actor,
-- admin_upsert_reserved_slug (X26) và purge hồ sơ xác minh (files_purge_after).
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;

insert into auth.users (id, email, aud, role)
select pg_temp.u(290000 + n), 'u' || n || '@t29.local', 'authenticated', 'authenticated' from generate_series(1, 9) n;
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  (pg_temp.u(290001), 'photographer-t29a', 'T29A', 'v1', now()),
  (pg_temp.u(290002), 'photographer-t29b', 'T29B', 'v1', now()),
  (pg_temp.u(290003), 'photographer-t29c', 'T29C', 'v1', now()),
  (pg_temp.u(290004), 'photographer-t29d', 'T29D', 'v1', now());
insert into public.operators (user_id, role) values (pg_temp.u(290008), 'admin'), (pg_temp.u(290009), 'moderator');
create function pg_temp.sub(p_n integer, p_c integer, p_sum integer) returns void language sql as $$
  update public.photographer_public set rating_count = p_c, rating_sum = p_sum where owner_id = pg_temp.u(p_n)
$$;

-- ---------------------------------------------------------------- 2. rating công khai
select pg_temp.sub(290001, 0, 0);
select pg_temp.sub(290002, 2, 10);
select pg_temp.sub(290003, 3, 14);
select pg_temp.sub(290004, 32, 157);
select is(public.public_get_profile('photographer-t29a') -> 'profile' -> 'rating', '{"count": 0}'::jsonb, 'chưa có đánh giá: chỉ count = 0');
select is(public.public_get_profile('photographer-t29b') -> 'profile' -> 'rating', '{"count": 2}'::jsonb, 'dưới 3 đánh giá: chỉ count, không avg (BR-67)');
select is(public.public_get_profile('photographer-t29c') -> 'profile' -> 'rating', '{"count": 3, "avg": 4.7}'::jsonb, 'đúng ngưỡng 3: có avg (14/3 = 4,7)');
select is((public.public_get_profile('photographer-t29d') -> 'profile' -> 'rating' ->> 'avg')::numeric, 4.9, 'avg làm tròn một chữ số (157/32 = 4,9)');
select ok(public.public_get_profile('photographer-t29d') -> 'profile' ? 'displayName'
      and public.public_get_profile('photographer-t29d') ? 'packages', 'các khoá cũ giữ nguyên');
select pg_temp.as_user(pg_temp.u(290001));
set local role authenticated;
select is(public.customer_get_photographer_page('photographer-t29c') -> 'profile' -> 'rating', '{"count": 3, "avg": 4.7}'::jsonb,
  'customer_get_photographer_page (bọc public_get_profile) cũng có rating');
reset role;
select ok(not has_function_privilege('anon', 'public.public_get_profile(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.public_get_profile(text)', 'execute')
      and has_function_privilege('service_role', 'public.public_get_profile(text)', 'execute'), 'grant public_get_profile giữ nguyên (service_role)');

-- ---------------------------------------------------------------- 3. admin_set_feature_flag
select throws_ok($$select public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'lý do đủ dài', null)$$, '42501', 'OPERATOR_REQUIRED', 'cờ: thiếu actor');
select throws_ok(format($$select public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'lý do đủ dài', %L)$$, pg_temp.u(290009)),
  '42501', 'OPERATOR_REQUIRED', 'cờ: moderator không đủ quyền');
select is(public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'bật thử', pg_temp.u(290008)) ->> 'ok', 'true', 'cờ: admin bật được');
select is((select actor_id from public.audit_log where action = 'feature_flag_set' order by id desc limit 1), pg_temp.u(290008), 'cờ: audit actor_id');

-- ---------------------------------------------------------------- 4. admin_* cũ: p_actor bắt buộc
select ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('admin_suspend_profile', 'admin_unsuspend_profile', 'admin_set_plan', 'admin_close_report', 'admin_export_owner_data')
  and p.pronargdefaults > 0), '5 hàm admin_* cũ không còn tham số có default');
select ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('admin_suspend_profile', 'admin_unsuspend_profile') and p.pronargs = 2), 'chữ ký 2 tham số không còn');
select throws_ok($$select public.admin_suspend_profile(pg_temp.u(290002), 'khoá thử nghiệm', null)$$, '42501', 'OPERATOR_REQUIRED', 'suspend: actor null bị từ chối');
select throws_ok($$select public.admin_unsuspend_profile(pg_temp.u(290002), 'mở khoá thử', null)$$, '42501', 'OPERATOR_REQUIRED', 'unsuspend: actor null bị từ chối');
select throws_ok($$select public.admin_set_plan(pg_temp.u(290002), current_date + 30, 99000, 'REF', 'đã nhận tiền', null)$$, '42501', 'OPERATOR_REQUIRED', 'set_plan: actor null bị từ chối');
select throws_ok($$select public.admin_close_report(gen_random_uuid(), 'dismissed', 'không đủ căn cứ', null)$$, '42501', 'OPERATOR_REQUIRED', 'close_report: actor null bị từ chối');
select throws_ok($$select public.admin_export_owner_data(pg_temp.u(290002), 'chủ thể yêu cầu', null)$$, '42501', 'OPERATOR_REQUIRED', 'export: actor null bị từ chối');
select throws_ok(format($$select public.admin_suspend_profile(%L, 'khoá thử nghiệm', %L)$$, pg_temp.u(290002), pg_temp.u(290001)),
  '42501', 'OPERATOR_REQUIRED', 'suspend: người dùng thường không phải operator');
select throws_ok(format($$select public.admin_suspend_profile(%L, 'x', %L)$$, pg_temp.u(290002), pg_temp.u(290009)), '22023', 'REASON_REQUIRED', 'suspend: thiếu lý do');
select is(public.admin_suspend_profile(pg_temp.u(290002), 'khoá thử nghiệm', pg_temp.u(290009)) ->> 'ok', 'true', 'suspend: moderator hợp lệ');
select is((select status from public.profiles where id = pg_temp.u(290002)), 'suspended', 'suspend: hồ sơ bị khoá');
select is((select count(*)::int from public.audit_log where action = 'profile_suspended' and actor_id = pg_temp.u(290009)), 1, 'suspend: audit profile_suspended có actor_id');
select is(public.admin_unsuspend_profile(pg_temp.u(290002), 'xem xét lại', pg_temp.u(290009)) ->> 'ok', 'true', 'unsuspend: gỡ khoá');
select is((select status from public.profiles where id = pg_temp.u(290002)), 'active', 'unsuspend: hồ sơ mở lại');
select is(public.admin_set_plan(pg_temp.u(290003), current_date + 30, 99000, 'REF-T29', 'đã nhận chuyển khoản', pg_temp.u(290009)) ->> 'ok', 'true', 'set_plan: có actor');
select is((select actor_id from public.audit_log where action = 'plan_set' order by id desc limit 1), pg_temp.u(290009), 'set_plan: audit actor_id');
select is(public.admin_export_owner_data(pg_temp.u(290003), 'chủ thể yêu cầu', pg_temp.u(290009)) ->> 'ok', 'true', 'export: có actor');
select is((select actor_id from public.audit_log where action = 'data_exported' order by id desc limit 1), pg_temp.u(290009), 'export: audit actor_id');
select ok(not has_function_privilege('authenticated', 'public.admin_set_plan(uuid, date, bigint, text, text, uuid)', 'execute')
      and has_function_privilege('service_role', 'public.admin_set_plan(uuid, date, bigint, text, text, uuid)', 'execute'), 'admin_set_plan chỉ service_role');

-- ---------------------------------------------------------------- 5. admin_upsert_reserved_slug (X26)
select ok(not has_function_privilege('authenticated', 'public.admin_upsert_reserved_slug(text, text, boolean, text, uuid)', 'execute')
      and not has_function_privilege('anon', 'public.admin_upsert_reserved_slug(text, text, boolean, text, uuid)', 'execute')
      and has_function_privilege('service_role', 'public.admin_upsert_reserved_slug(text, text, boolean, text, uuid)', 'execute'), 'upsert_reserved_slug chỉ service_role');
select throws_ok($$select public.admin_upsert_reserved_slug('thuong-hieu-x', 'brand', true, 'bảo vệ thương hiệu', null)$$, '42501', 'OPERATOR_REQUIRED', 'reserved: thiếu actor');
select is(public.admin_upsert_reserved_slug('Sai Slug', 'brand', true, 'bảo vệ thương hiệu', pg_temp.u(290009)) ->> 'error', 'VALIDATION', 'reserved: slug sai định dạng');
select is(public.admin_upsert_reserved_slug('thuong-hieu-x', 'khac', true, 'bảo vệ thương hiệu', pg_temp.u(290009)) ->> 'error', 'VALIDATION', 'reserved: kind lạ');
select is(public.admin_upsert_reserved_slug('thuong-hieu-x', 'brand', true, 'bảo vệ thương hiệu', pg_temp.u(290009)) ->> 'created', 'true', 'reserved: thêm mới');
select is((select kind || ':' || active::text from public.reserved_slugs where slug = 'thuong-hieu-x'), 'brand:true', 'reserved: lưu kind/active');
select is((public.admin_upsert_reserved_slug('photographer-t29a', 'person', true, 'trùng tên người nổi tiếng', pg_temp.u(290008)) ->> 'inUse')::boolean, true,
  'reserved: slug đang có hồ sơ dùng → inUse');
select is((select slug from public.profiles where id = pg_temp.u(290001)), 'photographer-t29a', 'reserved: không đổi slug của hồ sơ đang dùng');
select is(public.admin_upsert_reserved_slug('thuong-hieu-x', 'brand', false, 'gỡ cấm', pg_temp.u(290009)) ->> 'created', 'false', 'reserved: gỡ (active = false)');
select is((select count(*)::int from public.audit_log where action = 'reserved_slug_upserted' and actor_id = pg_temp.u(290009)), 2, 'reserved: audit mỗi lần upsert thành công (không ghi khi VALIDATION)');
select pg_temp.as_user(pg_temp.u(290004));
set local role authenticated;
select is(public.owner_check_slug('api') ->> 'available', 'false', 'owner_check_slug: slug cấm đang active bị chặn');
select is(public.owner_check_slug('thuong-hieu-x') ->> 'available', 'true', 'owner_check_slug: slug đã gỡ cấm (active = false) dùng được');
reset role;

select * from finish();
rollback;
