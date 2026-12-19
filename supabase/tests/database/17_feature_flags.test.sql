-- `feature_flags` (docs/28 §2.18, X22; P28-01, P28-02, P28-35, P28-58 phần cờ): seed tắt trong migration, không grant,
-- chỉ service_role ghi qua admin_set_feature_flag có lý do + audit.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Người vận hành: admin (…17a1), moderator (…17a2), và một user không phải operator (…17a3).
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000017a1', 'admin17@t17.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000017a2', 'mod17@t17.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000017a3', 'user17@t17.local', 'authenticated', 'authenticated');
insert into public.operators (user_id, role) values
  ('00000000-0000-0000-0000-0000000017a1', 'admin'), ('00000000-0000-0000-0000-0000000017a2', 'moderator');

select is((select relrowsecurity from pg_class where oid = 'public.feature_flags'::regclass), true, 'RLS bật');
select ok(not has_table_privilege('anon', 'public.feature_flags', 'select'), 'anon không select');
select ok(not has_table_privilege('authenticated', 'public.feature_flags', 'select')
      and not has_table_privilege('authenticated', 'public.feature_flags', 'update'), 'authenticated không đọc/ghi');
select is((select enabled from public.feature_flags where key = 'PHOTO_UPLOAD_ENABLED'), false, 'seed trong migration: PHOTO_UPLOAD_ENABLED tắt');
select throws_ok($$insert into public.feature_flags (key) values ('SOMETHING_ELSE')$$, '23514', null, 'khoá lạ bị từ chối (thêm khoá bằng migration)');

select is(public.internal_feature_enabled('PHOTO_UPLOAD_ENABLED'), false, 'internal_feature_enabled: tắt');
select is(public.internal_feature_enabled('UNKNOWN'), false, 'internal_feature_enabled: khoá lạ = tắt');
select ok(not has_function_privilege('authenticated', 'public.internal_feature_enabled(text)', 'execute')
      and not has_function_privilege('anon', 'public.internal_feature_enabled(text)', 'execute')
      and not has_function_privilege('service_role', 'public.internal_feature_enabled(text)', 'execute'), 'internal_feature_enabled nội bộ');

select ok(not has_function_privilege('anon', 'public.admin_set_feature_flag(text, boolean, text, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_set_feature_flag(text, boolean, text, uuid)', 'execute'),
  'anon/authenticated không execute admin_set_feature_flag');
select ok(has_function_privilege('service_role', 'public.admin_set_feature_flag(text, boolean, text, uuid)', 'execute'),
  'service_role execute admin_set_feature_flag');

select throws_ok($$select public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'x', '00000000-0000-0000-0000-0000000017a1')$$,
  '22023', 'REASON_REQUIRED', 'thiếu lý do → REASON_REQUIRED');
select throws_ok($$select public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'lý do đủ dài', null)$$, '42501', 'OPERATOR_REQUIRED',
  'thiếu p_actor → OPERATOR_REQUIRED');
select throws_ok($$select public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'lý do đủ dài', '00000000-0000-0000-0000-0000000017a3')$$,
  '42501', 'OPERATOR_REQUIRED', 'p_actor không phải operator → OPERATOR_REQUIRED');
select throws_ok($$select public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'lý do đủ dài', '00000000-0000-0000-0000-0000000017a2')$$,
  '42501', 'OPERATOR_REQUIRED', 'moderator không đủ quyền (cần admin)');
select is(public.internal_feature_enabled('PHOTO_UPLOAD_ENABLED'), false, 'các lần bị từ chối không đổi cờ');
select is(public.admin_set_feature_flag('NOPE', true, 'lý do đủ dài', '00000000-0000-0000-0000-0000000017a1') ->> 'error', 'NOT_FOUND',
  'khoá không có → NOT_FOUND');
select is(public.admin_set_feature_flag('PHOTO_UPLOAD_ENABLED', true, 'bật thử nghiệm', '00000000-0000-0000-0000-0000000017a1') ->> 'enabled',
  'true', 'bật cờ');
select is(public.internal_feature_enabled('PHOTO_UPLOAD_ENABLED'), true, 'internal_feature_enabled thấy cờ đã bật');
select is((select actor || ':' || action || ':' || (data ->> 'enabled') from public.audit_log
            where action = 'feature_flag_set' order by id desc limit 1), 'operator:feature_flag_set:true', 'ghi audit_log feature_flag_set');
select is((select updated_by::text from public.feature_flags where key = 'PHOTO_UPLOAD_ENABLED'),
  '00000000-0000-0000-0000-0000000017a1', 'ghi updated_by');
select is((select actor_id::text from public.audit_log where action = 'feature_flag_set' order by id desc limit 1),
  '00000000-0000-0000-0000-0000000017a1', 'audit_log ghi actor_id');

select * from finish();
rollback;
