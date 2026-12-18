-- Bước C — hàng đợi xử lý ảnh, kiểm duyệt (admin_*), khiếu nại, đọc công khai, điều kiện hiện Khám phá
-- (docs/28 §6.4: P28-25, P28-26, P28-35, P28-47, P28-58, P28-46 phần S1; BR-57, BR-58, BR-59, BR-61, BR-62, BR-72).
begin;
create extension if not exists pgtap with schema extensions;
select plan(86);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000020a1', 'a20@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000020a2', 'b20@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000020b1', 'op1@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000020b2', 'op2@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000020b3', 'nobody@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000020a1', 'photographer-t20a', 'A', 'v1', now()),
  ('00000000-0000-0000-0000-0000000020a2', 'photographer-t20b', 'B', 'v1', now());
insert into public.operators (user_id, role) values
  ('00000000-0000-0000-0000-0000000020b1', 'moderator'), ('00000000-0000-0000-0000-0000000020b2', 'admin');
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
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

-- ---------------------------------------------------------------- media-process: claim / complete (BR-58, BR-61, BR-62)
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, original_path, mime, bytes, width, height, has_people, subjects_consent, subjects_consent_at) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000020a1', 'sample', 'processing', pg_temp.hex(1),
   '00000000-0000-0000-0000-0000000020a1/20000000-0000-0000-0000-000000000001/original.jpg', 'image/jpeg', 1000, 2400, 1600, true, true, now()),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000020a1', 'sample', 'processing', pg_temp.hex(2),
   '00000000-0000-0000-0000-0000000020a1/20000000-0000-0000-0000-000000000002/original.png', 'image/png', 1000, 2400, 1600, false, false, null),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000020a1', 'sample', 'processing', pg_temp.hex(3),
   '00000000-0000-0000-0000-0000000020a1/20000000-0000-0000-0000-000000000003/original.jpg', 'image/jpeg', 1000, 2400, 1600, false, false, null);
-- ảnh đã duyệt của thợ B có phash gần ảnh #1 (khoảng cách 2 bit)
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, phash, reviewed_at) values
  ('20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000020a2', 'sample', 'approved', pg_temp.hex(900), 4660, now());

select is(jsonb_array_length(public.system_claim_media_jobs(2)), 2, 'claim: lấy tối đa p_limit hàng processing');
select is((select process_attempts::int from public.portfolio_media where id = '20000000-0000-0000-0000-000000000001'), 1, 'claim: tăng process_attempts');
select ok((select next_attempt_at > now() + interval '2 minutes' from public.portfolio_media where id = '20000000-0000-0000-0000-000000000001'),
  'claim: thuê 3 phút (next_attempt_at)');
select is(jsonb_array_length(public.system_claim_media_jobs(5)), 1, 'claim: hàng đã thuê không bị lấy lại');
select is(public.system_claim_media_jobs(5), '[]'::jsonb, 'claim: hết việc → mảng rỗng');
select throws_ok($$select public.system_claim_media_jobs(0)$$, 'P0001', 'invalid limit', 'claim: p_limit sai');

select is(public.system_complete_media_job(jsonb_build_array(
  jsonb_build_object('id', '20000000-0000-0000-0000-000000000001', 'ok', true, 'width', 2400, 'height', 1600, 'phash', '4663', 'blurhash', 'LEHV6nWB2yk8pyo0adR*.7kCMdnj', 'originalDeleted', true),
  jsonb_build_object('id', '20000000-0000-0000-0000-000000000002', 'ok', true, 'width', 2400, 'height', 1600, 'phash', '-9000000000000000001', 'blurhash', 'LEHV6nWB2yk8pyo0adR*.7kCMdnj', 'originalDeleted', true),
  jsonb_build_object('id', '20000000-0000-0000-0000-000000000003', 'ok', false, 'error', 'ANIMATED!<>', 'originalDeleted', true))), 3,
  'complete: ghi kết quả 3 hàng');
select is((select status || ':' || coalesce(original_path, 'NULL') from public.portfolio_media where id = '20000000-0000-0000-0000-000000000001'),
  'pending_review:NULL', 'BR-58: thành công ⇒ pending_review và original_path = null');
select is((select reject_code from public.portfolio_media where id = '20000000-0000-0000-0000-000000000003'), 'ANIMATED',
  'lỗi kỹ thuật ⇒ rejected + reject_code đã lọc [A-Za-z0-9_]');
select is((select status from public.portfolio_media where id = '20000000-0000-0000-0000-000000000003'), 'rejected', 'lỗi kỹ thuật ⇒ rejected');
select is((select flags from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000001'),
  array['HAS_PEOPLE', 'DUP_OTHER_OWNER'], 'BR-61/62: cờ HAS_PEOPLE + DUP_OTHER_OWNER');
select is((select priority::int from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000001'), 1, 'ảnh nghi trùng ưu tiên 1');
select is((select status from public.portfolio_media where id = '20000000-0000-0000-0000-000000000001'), 'pending_review',
  'BR-62: nghi trùng KHÔNG tự duyệt/tự từ chối');
select is((select flags from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000002'), '{}'::text[], 'ảnh phash xa: không cờ');
select is((select count(*)::int from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000003'), 0, 'ảnh rejected kỹ thuật: không vào hàng chờ');

-- thử lại + hết 3 lần → PROCESS_FAILED
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, original_path, process_attempts) values
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000020a1', 'sample', 'processing', pg_temp.hex(4), 'x/y/original.jpg', 1);
select public.system_complete_media_job('[{"id":"20000000-0000-0000-0000-000000000004","ok":false,"error":"PROCESS_FAILED"}]');
select is((select status from public.portfolio_media where id = '20000000-0000-0000-0000-000000000004'), 'processing', 'PROCESS_FAILED lần 1: thử lại');
update public.portfolio_media set process_attempts = 3, next_attempt_at = now() - interval '1 minute' where id = '20000000-0000-0000-0000-000000000004';
select is(public.system_claim_media_jobs(5), '[]'::jsonb, 'hết 3 lần: không giao nữa');
select is((select status || ':' || reject_code from public.portfolio_media where id = '20000000-0000-0000-0000-000000000004'), 'rejected:PROCESS_FAILED',
  'hết 3 lần ⇒ rejected PROCESS_FAILED');

-- ---------------------------------------------------------------- admin_* chỉ cho operator, bắt buộc lý do (P28-35)
select throws_ok($$select public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'approve', null, null, '00000000-0000-0000-0000-0000000020b3', 'lý do đủ dài')$$,
  '42501', 'OPERATOR_REQUIRED', 'P28-35: p_actor không thuộc operators ⇒ lỗi');
select throws_ok($$select public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'approve', null, null, null, 'lý do đủ dài')$$,
  '42501', 'OPERATOR_REQUIRED', 'p_actor null ⇒ lỗi');
select throws_ok($$select public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'approve', null, null, '00000000-0000-0000-0000-0000000020b1', 'x')$$,
  '22023', 'REASON_REQUIRED', 'P28-35: thiếu p_reason ⇒ REASON_REQUIRED');
select throws_ok($$select public.admin_list_moderation_queue('media', 'pending', false, 0, 20, '00000000-0000-0000-0000-0000000020b3')$$,
  '42501', 'OPERATOR_REQUIRED', 'admin_list_moderation_queue: non-operator bị từ chối');
select throws_ok($$select public.admin_claim_moderation_item(1, '00000000-0000-0000-0000-0000000020b3')$$, '42501', 'OPERATOR_REQUIRED', 'claim: non-operator bị từ chối');
select throws_ok($$select public.admin_list_appeals('open', 0, 20, '00000000-0000-0000-0000-0000000020b3')$$, '42501', 'OPERATOR_REQUIRED', 'admin_list_appeals: non-operator bị từ chối');
select throws_ok($$select public.admin_decide_appeal(1, 'upheld', 'OK', 'lý do đủ dài', '00000000-0000-0000-0000-0000000020b3')$$, '42501', 'OPERATOR_REQUIRED', 'admin_decide_appeal: non-operator bị từ chối');
update public.operators set revoked_at = now() where user_id = '00000000-0000-0000-0000-0000000020b2';
select throws_ok($$select public.admin_list_appeals('open', 0, 20, '00000000-0000-0000-0000-0000000020b2')$$, '42501', 'OPERATOR_REQUIRED', 'operator đã thu hồi bị từ chối');
update public.operators set revoked_at = null where user_id = '00000000-0000-0000-0000-0000000020b2';

-- hàng chờ
select is(jsonb_array_length(public.admin_list_moderation_queue('media', 'pending', false, 0, 20, '00000000-0000-0000-0000-0000000020b1') -> 'items'), 2,
  'hàng chờ: 2 ảnh pending_review');
select is(public.admin_list_moderation_queue('media', 'pending', false, 0, 20, '00000000-0000-0000-0000-0000000020b1') -> 'items' -> 0 ->> 'subjectId',
  '20000000-0000-0000-0000-000000000001', 'hàng chờ: priority cao trước');
select is(jsonb_array_length(public.admin_list_moderation_queue('media', 'pending', true, 0, 20, '00000000-0000-0000-0000-0000000020b1') -> 'items'), 1,
  'X25: p_only_unflagged bỏ ảnh có cờ');
select is((public.admin_claim_moderation_item((select id from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000002'),
  '00000000-0000-0000-0000-0000000020b1') ->> 'ok')::boolean, true, 'claim item');
select is(public.admin_claim_moderation_item((select id from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000002'),
  '00000000-0000-0000-0000-0000000020b2') ->> 'detail', 'CLAIMED_BY_OTHER', 'item đang bị người khác nhận trong 15 phút');
select is(public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'approve', null, null, '00000000-0000-0000-0000-0000000020b2', 'duyệt thử nghiệm') ->> 'detail',
  'CLAIMED_BY_OTHER', 'không quyết thay ảnh đang bị nhận');

-- ---------------------------------------------------------------- duyệt ảnh: cần đủ 3 cỡ ở bucket công khai (P28-26)
select is(public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'approve', null, null, '00000000-0000-0000-0000-0000000020b1', 'duyệt thử nghiệm') -> 'codes',
  '["PUBLIC_COPY_MISSING"]'::jsonb, 'P28-26: thiếu bản sao công khai ⇒ từ chối approve');
select pg_temp.pub('20000000-0000-0000-0000-000000000002');
select is(public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'approve', null, null, '00000000-0000-0000-0000-0000000020b1', 'duyệt thử nghiệm') ->> 'status',
  'approved', 'approve khi đủ 3 cỡ');
select is((select status from public.moderation_items where subject_id = '20000000-0000-0000-0000-000000000002'), 'decided', 'approve: item decided');
select is((select count(*)::int from public.moderation_decisions where subject_id = '20000000-0000-0000-0000-000000000002' and decision = 'approve'), 1,
  'approve: ghi moderation_decisions');
select is((select count(*)::int from public.audit_log where action = 'media_approved' and actor = 'operator'
            and actor_id = '00000000-0000-0000-0000-0000000020b1' and subject_owner_id = '00000000-0000-0000-0000-0000000020a1'), 1, 'approve: ghi audit_log operator');
select is((select count(*)::int from public.notifications_outbox where user_id = '00000000-0000-0000-0000-0000000020a1' and kind = 'media_decision'), 1,
  'approve: outbox media_decision (không chi tiết)');
select throws_ok($$update public.moderation_decisions set note = 'sửa'$$, '42501', 'APPEND_ONLY', 'P28-26: moderation_decisions append-only (update)');
select throws_ok($$delete from public.moderation_decisions$$, '42501', 'APPEND_ONLY', 'P28-26: moderation_decisions append-only (delete)');

-- reject: mã P01..P09, P09 cần ghi chú
select is(pg_temp.err(public.admin_decide_media('20000000-0000-0000-0000-000000000001', 'reject', 'XX', null, '00000000-0000-0000-0000-0000000020b1', 'từ chối thử')), 'VALIDATION',
  'reject: mã ngoài P01..P09 ⇒ VALIDATION');
select is(pg_temp.err(public.admin_decide_media('20000000-0000-0000-0000-000000000001', 'reject', null, null, '00000000-0000-0000-0000-0000000020b1', 'từ chối thử')), 'VALIDATION',
  'P28-26: reject thiếu reject_code ⇒ VALIDATION');
select is(pg_temp.err(public.admin_decide_media('20000000-0000-0000-0000-000000000001', 'reject', 'P09', null, '00000000-0000-0000-0000-0000000020b1', 'từ chối thử')), 'VALIDATION',
  'P09 bắt buộc ghi chú');
select is(public.admin_decide_media('20000000-0000-0000-0000-000000000001', 'reject', 'P03', 'trùng ảnh thợ khác', '00000000-0000-0000-0000-0000000020b1', 'từ chối thử') ->> 'status',
  'rejected', 'reject P03');
select is((select reject_code || ':' || reviewed_by::text from public.portfolio_media where id = '20000000-0000-0000-0000-000000000001'),
  'P03:00000000-0000-0000-0000-0000000020b1', 'reject: lưu reject_code + người duyệt');
select is(pg_temp.err(public.admin_decide_media('20000000-0000-0000-0000-000000000001', 'approve', null, null, '00000000-0000-0000-0000-0000000020b1', 'duyệt lại')), 'INVALID_TRANSITION',
  'ảnh đã rejected không approve lại bằng decide_media (dùng khiếu nại)');

-- ---------------------------------------------------------------- đọc công khai (P28-25, BR-57)
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, hidden_by_owner) values
  ('20000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000020a1', 'sample', 'approved', pg_temp.hex(51), true),
  ('20000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000020a1', 'sample', 'pending_review', pg_temp.hex(52), false),
  ('20000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000020a1', 'sample', 'removed', pg_temp.hex(53), false);
select is((select jsonb_agg(i ->> 'id') from jsonb_array_elements(public.public_get_media('photographer-t20a') -> 'items') i),
  '["20000000-0000-0000-0000-000000000002"]'::jsonb, 'P28-25: public_get_media chỉ trả ảnh approved, không ẩn');
select is(jsonb_array_length(public.public_get_profile('photographer-t20a') -> 'portfolio'), 1, 'P28-25: public_get_profile.portfolio chỉ ảnh approved');
select is((public.public_get_profile('photographer-t20a') -> 'profile' ->> 'sampleCount')::int, 1, 'sampleCount chỉ đếm ảnh công khai');
select is(public.public_get_media('photographer-t20a') -> 'items' -> 0 -> 'paths' ->> 'w1080', '20000000-0000-0000-0000-000000000002/w1080.webp',
  'đường dẫn công khai dựng từ media_id, không chứa owner_id');
select ok(public.public_get_media('photographer-t20a')::text !~ '0000000020a1', 'public_get_media không lộ owner_id');
select ok(public.public_get_profile('photographer-t20a') ? 'ok' and (public.public_get_profile('photographer-t20a') -> 'profile') ?& array['slug', 'displayName', 'bio', 'avatarUrl', 'timezone', 'cancelPolicy', 'acceptsDeposit'],
  'public_get_profile: khoá cũ còn nguyên (tương thích ngược)');
select is(pg_temp.err(public.public_get_media('khong-co')), 'NOT_FOUND', 'public_get_media: slug lạ ⇒ NOT_FOUND');

-- hide / restore (X19, P28-58)
select is(public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'hide', 'REPORT', null, '00000000-0000-0000-0000-0000000020b1', 'báo cáo S1') ->> 'status',
  'approved', 'hide: status giữ nguyên approved');
select is((select hidden_by_operator from public.portfolio_media where id = '20000000-0000-0000-0000-000000000002'), true, 'hide: hidden_by_operator = true');
select is(jsonb_array_length(public.public_get_media('photographer-t20a') -> 'items'), 0, 'P28-58: ảnh bị hide biến mất khỏi public_get_media');
select is((select count(*)::int from public.moderation_actions where subject_id = '20000000-0000-0000-0000-000000000002' and kind = 'hide_content' and active), 1,
  'hide ghi moderation_actions (S1)');
select is(public.admin_decide_media('20000000-0000-0000-0000-000000000002', 'restore', 'REPORT_CLEARED', null, '00000000-0000-0000-0000-0000000020b1', 'gỡ ẩn') ->> 'ok', 'true', 'restore');
select is(jsonb_array_length(public.public_get_media('photographer-t20a') -> 'items'), 1, 'restore: ảnh hiện lại');
select is(pg_temp.err(public.admin_decide_media('20000000-0000-0000-0000-000000000001', 'hide', 'X', null, '00000000-0000-0000-0000-0000000020b1', 'ẩn thử')), 'INVALID_TRANSITION',
  'hide chỉ cho ảnh approved');

-- ---------------------------------------------------------------- khiếu nại (P28-47, BR-59)
select pg_temp.as_owner('00000000-0000-0000-0000-0000000020a1');
select is(pg_temp.err(public.owner_appeal_media('20000000-0000-0000-0000-000000000003', 'xin xem lại')), 'NOT_FOUND', 'lỗi kỹ thuật không khiếu nại được');
select is(pg_temp.err(public.owner_appeal_media('20000000-0000-0000-0000-000000000002', 'xin xem lại')), 'NOT_FOUND', 'ảnh approved không khiếu nại');
select is(pg_temp.err(public.owner_appeal_media('20000000-0000-0000-0000-000000000001', '')), 'VALIDATION', 'khiếu nại thiếu nội dung');
select is((public.owner_appeal_media('20000000-0000-0000-0000-000000000001', 'Ảnh này do tôi chụp') ->> 'ok')::boolean, true, 'khiếu nại ảnh P03');
select is(pg_temp.err(public.owner_appeal_media('20000000-0000-0000-0000-000000000001', 'lần hai')), 'ALREADY_EXISTS', 'P28-47: khiếu nại lần 2 ⇒ ALREADY_EXISTS');
select is((select count(*)::int from jsonb_array_elements(public.owner_list_moderation_notices() -> 'items') i where i ->> 'noticeType' = 'media'), 1, 'thông báo kiểm duyệt: có ảnh bị từ chối');
select is((select i ->> 'reasonCode' from jsonb_array_elements(public.owner_list_moderation_notices() -> 'items') i where i ->> 'noticeType' = 'media'), 'P03', 'thông báo: mã P03');
reset role;
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, reject_code, reviewed_at) values
  ('20000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000020a1', 'sample', 'rejected', pg_temp.hex(61), 'P05', now() - interval '15 days');
select pg_temp.as_owner('00000000-0000-0000-0000-0000000020a1');
select is(pg_temp.err(public.owner_appeal_media('20000000-0000-0000-0000-0000000000d1', 'quá hạn')), 'WINDOW_CLOSED', 'P28-47: quá 14 ngày ⇒ WINDOW_CLOSED');
select throws_ok($$select 1 from public.moderation_appeals$$, '42501', null, 'thợ không đọc bảng khiếu nại');
reset role;

select is(jsonb_array_length(public.admin_list_appeals('open', 0, 20, '00000000-0000-0000-0000-0000000020b1') -> 'items'), 1, 'admin_list_appeals: 1 khiếu nại mở');
select is(public.admin_decide_appeal(
  (select id from public.moderation_appeals limit 1), 'upheld', 'APPEAL_OK', 'xem lại thấy hợp lệ', '00000000-0000-0000-0000-0000000020b1') ->> 'detail',
  'SAME_REVIEWER_TOO_SOON', 'BR-72: cùng người quyết định gốc < 24 giờ ⇒ từ chối');
select is(public.admin_decide_appeal(
  (select id from public.moderation_appeals limit 1), 'upheld', 'APPEAL_OK', 'xem lại thấy hợp lệ', '00000000-0000-0000-0000-0000000020b2') -> 'codes',
  '["PUBLIC_COPY_MISSING"]'::jsonb, 'khiếu nại thắng cần đủ 3 cỡ như approve');
select pg_temp.pub('20000000-0000-0000-0000-000000000001');
select is(public.admin_decide_appeal(
  (select id from public.moderation_appeals limit 1), 'upheld', 'APPEAL_OK', 'xem lại thấy hợp lệ', '00000000-0000-0000-0000-0000000020b2') ->> 'status',
  'upheld', 'P28-47: khiếu nại thắng');
select is((select status from public.portfolio_media where id = '20000000-0000-0000-0000-000000000001'), 'approved', 'upheld ⇒ ảnh về approved');
select is((select count(*)::int from public.audit_log where action = 'appeal_decided' and actor_id = '00000000-0000-0000-0000-0000000020b2'), 1, 'ghi audit_log appeal_decided');
select is((select count(*)::int from public.notifications_outbox where user_id = '00000000-0000-0000-0000-0000000020a1' and kind = 'appeal_decided'), 1, 'outbox appeal_decided cho người khiếu nại');
select is(pg_temp.err(public.admin_decide_appeal((select id from public.moderation_appeals limit 1), 'rejected', 'X', 'lần hai thử', '00000000-0000-0000-0000-0000000020b2')),
  'INVALID_TRANSITION', 'khiếu nại đã quyết không quyết lại');

-- ---------------------------------------------------------------- điều kiện hiện: ảnh duyệt/ẩn ảnh hưởng SAMPLES_MIN, bìa
update public.portfolio_media set status = 'removed' where owner_id = '00000000-0000-0000-0000-0000000020a1' and id not in
  ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');
insert into public.portfolio_media (owner_id, kind, status, content_sha256, reviewed_at)
  select '00000000-0000-0000-0000-0000000020a1', 'sample', 'approved', pg_temp.hex(100 + g), now() from generate_series(1, 5) g;
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256) values
  ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000020a1', 'sample', 'pending_review', pg_temp.hex(70));
select pg_temp.as_owner('00000000-0000-0000-0000-0000000020a1');
select is(pg_temp.err(public.owner_set_cover('20000000-0000-0000-0000-0000000000d1')), 'NOT_FOUND', 'bìa: ảnh đã removed ⇒ NOT_FOUND');
select is(pg_temp.err(public.owner_set_cover('20000000-0000-0000-0000-0000000000e1'::uuid)), 'NOT_ELIGIBLE', 'bìa: ảnh chưa duyệt ⇒ NOT_ELIGIBLE');
select is((public.owner_set_cover('20000000-0000-0000-0000-000000000002') ->> 'ok')::boolean, true, 'đặt bìa bằng ảnh đã duyệt');
select ok(not ('COVER_APPROVED' = any (array(select jsonb_array_elements_text(public.owner_set_media_hidden('20000000-0000-0000-0000-000000000001', false) -> 'blockedReasons')))),
  'có bìa đã duyệt ⇒ COVER_APPROVED đạt');
select ok(not ('SAMPLES_MIN' = any (array(select jsonb_array_elements_text(public.owner_set_media_hidden('20000000-0000-0000-0000-000000000001', false) -> 'blockedReasons')))),
  '6 ảnh mẫu đã duyệt không tính bìa ⇒ SAMPLES_MIN đạt');
select ok('SAMPLES_MIN' = any (array(select jsonb_array_elements_text(public.owner_set_media_hidden('20000000-0000-0000-0000-000000000001', true) -> 'blockedReasons'))),
  'ẩn 1 ảnh ⇒ còn 5 ảnh ngoài bìa ⇒ SAMPLES_MIN thiếu');
select is((select approved_sample_count::int from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000020a1'), 6, 'approved_sample_count cập nhật');
select is((public.owner_delete_media('20000000-0000-0000-0000-000000000002') -> 'blockedReasons')::jsonb @> '["COVER_APPROVED"]'::jsonb, true,
  'xoá ảnh đang làm bìa ⇒ bỏ bìa, COVER_APPROVED thiếu');
select is((select cover_media_id from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000020a1'), null, 'bìa được gỡ');
reset role;

select * from finish();
rollback;
