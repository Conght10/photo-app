-- Bước G `verification` (docs/28 §2.12, §3.5, §5.4, §5.6, §5.7; P28-09, P28-35, P28-49, P28-57; BR-63, BR-64).
begin;
create extension if not exists pgtap with schema extensions;
select plan(133);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true)
$$;
-- tệp tải lên (superuser, như Storage API sau khi policy cho phép)
create function pg_temp.put(p_owner uuid, p_vid uuid, p_file text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('verification-private', p_owner::text || '/' || p_vid::text || '/' || p_file)
$$;
create function pg_temp.vid(p_owner uuid) returns uuid language sql as $$
  select id from public.photographer_verifications where owner_id = p_owner and status in ('draft', 'pending') limit 1
$$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role) select pg_temp.u(260000 + n), 'u' || n || '@t26.local', 'authenticated', 'authenticated'
  from generate_series(1, 8) n;
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name) values
  (pg_temp.u(260001), 'photographer-t26a', 'T26A', 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A'),
  (pg_temp.u(260003), 'photographer-t26c', 'T26C', 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A'),   -- cùng TK với A
  (pg_temp.u(260004), 'photographer-t26d', 'T26D', 'v1', now(), '970415', '1111111111', 'TRAN B'),
  (pg_temp.u(260005), 'photographer-t26e', 'T26E', 'v1', now(), '970415', '2222222222', 'LE C');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  (pg_temp.u(260002), 'photographer-t26b', 'T26B', 'v1', now());             -- chưa khai ngân hàng
insert into public.operators (user_id, role) values (pg_temp.u(260007), 'moderator'), (pg_temp.u(260008), 'moderator');
update public.operators set revoked_at = now() where user_id = pg_temp.u(260008);

-- ---------------------------------------------------------------- phân quyền
select ok(not has_function_privilege('anon', 'public.owner_start_verification(text)', 'execute'), 'anon: owner_start_verification bị chặn');
select ok(has_function_privilege('authenticated', 'public.owner_submit_verification(uuid, text)', 'execute'), 'authenticated: owner_submit_verification được phép');
select ok(not has_function_privilege('authenticated', 'public.admin_decide_verification(uuid, text, text, boolean, text, jsonb, text, uuid)', 'execute'), 'authenticated: admin_decide_verification bị chặn');
select ok(has_function_privilege('service_role', 'public.admin_decide_verification(uuid, text, text, boolean, text, jsonb, text, uuid)', 'execute'), 'service_role: admin_decide_verification được phép');
select ok(not has_function_privilege('authenticated', 'public.admin_list_verifications(text, text, integer, integer, uuid)', 'execute'), 'authenticated: admin_list_verifications bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_issue_verification_url(uuid, uuid)', 'execute'), 'authenticated: admin_issue_verification_url bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_revoke_verification(uuid, text, uuid)', 'execute'), 'authenticated: admin_revoke_verification bị chặn');
select ok(not has_function_privilege('authenticated', 'public.system_expire_verification_rechecks()', 'execute'), 'authenticated: system_expire_verification_rechecks bị chặn');
select ok(not has_function_privilege('authenticated', 'public.system_purge_verification_files(uuid[])', 'execute'), 'authenticated: system_purge_verification_files bị chặn');
select ok(not has_function_privilege('authenticated', 'public.internal_bank_fingerprint(text, text)', 'execute'), 'authenticated: internal_bank_fingerprint bị chặn');
select ok(not has_function_privilege('service_role', 'public.internal_photographer_verified(uuid)', 'execute'), 'service_role: internal_photographer_verified bị chặn');
select ok((select relrowsecurity from pg_class where oid = 'public.photographer_verifications'::regclass), 'RLS bật trên photographer_verifications');
select ok(exists (select 1 from storage.buckets where id = 'verification-private' and not public and file_size_limit = 5242880), 'bucket verification-private riêng tư, 5 MiB');

-- ---------------------------------------------------------------- bắt đầu hồ sơ (P28-57, X18)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260002));
select is(public.owner_start_verification() -> 'codes' ->> 0, 'BANK_SET', 'thiếu ngân hàng → NOT_ELIGIBLE (BANK_SET)');
select pg_temp.as_user(pg_temp.u(260001));
select is(pg_temp.err(public.owner_start_verification('ekyc')), 'VALIDATION', 'ekyc chưa hỗ trợ → VALIDATION');
create temp table s1 as select public.owner_start_verification() r;
grant all on s1 to public;
select is((select r ->> 'ok' from s1), 'true', 'owner_start_verification ok');
select matches((select r ->> 'verificationCode' from s1), '^[A-HJ-NP-Z2-9]{6}$', 'mã 6 ký tự A–Z/2–9 không có I, O, 0, 1');
select is((select r ->> 'pathPrefix' from s1), pg_temp.u(260001)::text || '/' || (select r ->> 'verificationId' from s1) || '/', 'pathPrefix theo §3.2');
select is(pg_temp.err(public.owner_start_verification()), 'ALREADY_EXISTS', 'draft đang mở → ALREADY_EXISTS');
select is(public.owner_start_verification() ->> 'verificationId', (select r ->> 'verificationId' from s1), 'ALREADY_EXISTS kèm verificationId để tiếp tục');
select is(public.owner_get_verification() ->> 'status', 'draft', 'owner_get_verification: draft');
select is(public.owner_get_verification() ->> 'verificationCode', (select r ->> 'verificationCode' from s1), 'draft còn hạn trả mã');
select is(public.owner_get_verification() -> 'filesUploaded' ->> 'front', 'false', 'chưa có tệp mặt trước');
select ok(not (public.owner_get_verification()::text ~* 'path'), 'owner_get_verification không trả đường dẫn tệp (P28-57)');
select ok(public.owner_get_verification() ->> 'verificationId' is not null, 'owner_get_verification trả verificationId');

-- ---------------------------------------------------------------- RLS + column grant (P28-07, P28-09, P28-49)
select is((select count(*)::int from public.photographer_verifications), 1, 'thợ chỉ thấy hồ sơ của mình');
select throws_ok($$select doc_front_path from public.photographer_verifications$$, '42501', null, 'không đọc được doc_front_path');
select throws_ok($$select selfie_path from public.photographer_verifications$$, '42501', null, 'không đọc được selfie_path');
select throws_ok($$select verification_code from public.photographer_verifications$$, '42501', null, 'không đọc được verification_code');
select throws_ok($$select reviewed_by from public.photographer_verifications$$, '42501', null, 'không đọc được reviewed_by');
select throws_ok($$select bank_fingerprint from public.photographer_verifications$$, '42501', null, 'không đọc được bank_fingerprint');
select throws_ok($$update public.photographer_verifications set status = 'approved'$$, '42501', null, 'không update trực tiếp');
select throws_ok($$insert into public.photographer_verifications (owner_id) values ('00000000-0000-0000-0000-000000260001')$$, '42501', null, 'không insert trực tiếp');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'photographer_verifications'
            and column_name ~* '(back|mat_sau|id_number|cccd|dob)'), 0, 'không có cột mặt sau/số giấy tờ/ngày sinh (BR-64)');

-- ---------------------------------------------------------------- Storage policy (P28-24)
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('verification-private', %L)$$,
  pg_temp.u(260001)::text || '/' || (select r ->> 'verificationId' from s1) || '/front.jpg'), 'thợ tải front.jpg vào hồ sơ draft của mình');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('verification-private', %L)$$,
  pg_temp.u(260001)::text || '/' || (select r ->> 'verificationId' from s1) || '/back.jpg'), '42501', null, 'không tải mặt sau (BR-64)');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('verification-private', %L)$$,
  pg_temp.u(260002)::text || '/' || (select r ->> 'verificationId' from s1) || '/selfie.jpg'), '42501', null, 'không tải vào thư mục người khác');
select is((select count(*)::int from storage.objects where bucket_id = 'verification-private'), 0, 'không đọc lại được tệp đã tải (insert-only)');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('verification-private', %L)$$,
  pg_temp.u(260001)::text || '/' || gen_random_uuid()::text || '/selfie.jpg'), '42501', null, 'không tải khi không có hàng draft');
select is(public.owner_get_verification() -> 'filesUploaded' ->> 'front', 'true', 'filesUploaded.front sau khi tải');

-- ---------------------------------------------------------------- nộp hồ sơ
select is(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s1), 'Nguyen Van A') -> 'codes' ->> 0, 'FILE_SELFIE',
  'thiếu selfie → NOT_ELIGIBLE (FILE_SELFIE)');
reset role;
select pg_temp.put(pg_temp.u(260001), (select (r ->> 'verificationId')::uuid from s1), 'selfie.png');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260002));
select is(pg_temp.err(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s1), null)), 'NOT_FOUND', 'thợ khác không nộp hồ sơ người khác');
select is(pg_temp.err(public.owner_cancel_verification((select (r ->> 'verificationId')::uuid from s1))), 'NOT_FOUND', 'thợ khác không huỷ hồ sơ người khác');
select pg_temp.as_user(pg_temp.u(260001));
select is(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s1), 'Nguyen Van A') ->> 'ok', 'true', 'nộp đủ tệp → ok');
select is(public.owner_get_verification() ->> 'status', 'pending', 'status = pending');
select is(pg_temp.err(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s1), null)), 'INVALID_TRANSITION', 'nộp lần hai → INVALID_TRANSITION');
select is(pg_temp.err(public.owner_cancel_verification((select (r ->> 'verificationId')::uuid from s1))), 'INVALID_TRANSITION', 'pending không huỷ được');
select is(pg_temp.err(public.owner_start_verification()), 'ALREADY_EXISTS', 'pending → start ALREADY_EXISTS');
select is(public.owner_start_verification() ->> 'status', 'pending', 'ALREADY_EXISTS kèm status pending');
select is(public.owner_mark_verification_transfer((select (r ->> 'verificationId')::uuid from s1)) ->> 'ok', 'true', 'Tôi đã chuyển → ok');
select is(public.owner_mark_verification_transfer((select (r ->> 'verificationId')::uuid from s1)) ->> 'ok', 'true', 'idempotent');
select is(public.owner_get_verification() ->> 'transferClaimed', 'true', 'transferClaimed = true');
reset role;
select is((select count(*)::int from public.moderation_items where subject_type = 'verification' and status = 'pending'
            and subject_id = (select (r ->> 'verificationId')::uuid from s1) and 'TRANSFER_CLAIMED' = any (flags)), 1,
  'vào hàng chờ duyệt kèm cờ TRANSFER_CLAIMED');
select ok((select doc_front_path = owner_id::text || '/' || id::text || '/front.jpg' and selfie_path like '%/selfie.png'
             from public.photographer_verifications where owner_id = pg_temp.u(260001)), 'đường dẫn tệp lưu ở server');

-- ---------------------------------------------------------------- admin: danh sách + URL + audit
set local role service_role;
select throws_ok($$select public.admin_list_verifications('pending', null, 0, 20, null)$$, '42501', null, 'thiếu p_actor → từ chối');
select throws_ok($$select public.admin_list_verifications('pending', null, 0, 20, '00000000-0000-0000-0000-000000260008')$$, '42501', null, 'operator đã thu hồi → từ chối');
select is(pg_temp.err(public.admin_list_verifications('weird', null, 0, 20, pg_temp.u(260007))), 'VALIDATION', 'status lạ → VALIDATION');
select is(jsonb_array_length(public.admin_list_verifications('pending', null, 0, 20, pg_temp.u(260007)) -> 'items'), 1, 'hàng chờ có 1 hồ sơ');
select is(public.admin_list_verifications('pending', null, 0, 20, pg_temp.u(260007)) #>> '{items,0,transferClaimed}', 'true', 'transferClaimed hiện cho vận hành');
select is(public.admin_list_verifications('pending', null, 0, 20, pg_temp.u(260007)) #>> '{items,0,declaredName}', 'Nguyen Van A', 'declaredName hiện');
select ok(not (public.admin_list_verifications('all', null, 0, 20, pg_temp.u(260007))::text ~* 'path'), 'danh sách không trả đường dẫn tệp');
select is(jsonb_array_length(public.admin_list_verifications('approved', 'manual_id', 0, 20, pg_temp.u(260007)) -> 'items'), 0, 'lọc approved: rỗng');
select is(public.admin_issue_verification_url(pg_temp.vid(pg_temp.u(260001)), pg_temp.u(260007)) ->> 'ok', 'true', 'admin_issue_verification_url ok');
select is((select count(*)::int from public.audit_log where action = 'verification_file_viewed' and actor = 'operator' and actor_id = pg_temp.u(260007)), 1, 'mỗi lần xem ghi audit verification_file_viewed');
select ok(not exists (select 1 from public.audit_log where action = 'verification_file_viewed' and data::text ~* '(front|selfie|\.jpg|\.png)'), 'audit không ghi đường dẫn tệp');

-- ---------------------------------------------------------------- admin_decide_verification
select throws_ok(format($$select public.admin_decide_verification(%L, 'approve', null, true, 'NGUYEN VAN A', null, '', %L)$$,
  pg_temp.vid(pg_temp.u(260001)), pg_temp.u(260007)), '22023', null, 'thiếu p_reason → REASON_REQUIRED');
select is(pg_temp.err(public.admin_decide_verification(pg_temp.vid(pg_temp.u(260001)), 'approve', null, false, 'NGUYEN VAN A', null, 'tên không khớp', pg_temp.u(260007))),
  'VALIDATION', 'approve cần p_name_matches_bank = true (BR-63)');
select is(pg_temp.err(public.admin_decide_verification(pg_temp.vid(pg_temp.u(260001)), 'reject', null, false, null, null, 'thiếu mã', pg_temp.u(260007))),
  'VALIDATION', 'reject cần mã');
select is(pg_temp.err(public.admin_decide_verification(gen_random_uuid(), 'approve', null, true, 'A', null, 'khong ton tai', pg_temp.u(260007))), 'NOT_FOUND', 'hồ sơ không tồn tại → NOT_FOUND');
select is(public.admin_decide_verification(pg_temp.vid(pg_temp.u(260001)), 'approve', null, true, 'nguyễn văn a', '{"payerName":"NGUYEN VAN A","at":"2026-12-19","extra":"x"}'::jsonb,
  'Giấy tờ và chuyển thử đạt', pg_temp.u(260007)) ->> 'status', 'approved', 'approve → approved');
select is((select verified_at is not null from public.photographer_public where owner_id = pg_temp.u(260001)), true, 'verified_at đặt trên photographer_public');
select is((select verified_name_norm from public.photographer_verifications where owner_id = pg_temp.u(260001) and status = 'approved'), 'NGUYEN VAN A', 'tên chuẩn hoá in hoa không dấu');
select ok((select bank_fingerprint ~ '^[0-9a-f]{64}$' and bank_fingerprint not like '%0123456789%' from public.photographer_verifications where owner_id = pg_temp.u(260001) and status = 'approved'), 'bank_fingerprint là băm, không chứa số TK');
select is((select bank_check ->> 'last4' from public.photographer_verifications where owner_id = pg_temp.u(260001) and status = 'approved'), '6789', 'bank_check chỉ giữ last4');
select ok((select not (bank_check ? 'extra') from public.photographer_verifications where owner_id = pg_temp.u(260001) and status = 'approved'), 'bank_check chỉ giữ khoá cho phép');
select ok((select files_purge_after between now() + interval '29 days' and now() + interval '31 days' and verification_code is null
             from public.photographer_verifications where owner_id = pg_temp.u(260001) and status = 'approved'), 'tệp xoá sau 30 ngày; mã bị xoá');
select is((select count(*)::int from public.audit_log where action = 'verification_approved' and actor_id = pg_temp.u(260007)), 1, 'audit verification_approved có actor_id');
select is((select count(*)::int from public.notifications_outbox where kind = 'verification_decided' and user_id = pg_temp.u(260001) and payload ->> 'result' = 'approved'), 1, 'outbox verification_decided (approved)');
select is((select count(*)::int from public.moderation_decisions where subject_type = 'verification' and decision = 'approve' and decided_by = pg_temp.u(260007)), 1, 'moderation_decisions ghi quyết định');
select is((select count(*)::int from public.moderation_items where subject_type = 'verification' and status <> 'decided'), 0, 'hàng chờ đã đóng');
select is(pg_temp.err(public.admin_decide_verification(gen_random_uuid(), 'reject', 'X', false, null, null, 'lần hai', pg_temp.u(260007))), 'NOT_FOUND', 'không còn hồ sơ mở');
reset role;
select ok(public.internal_photographer_verified(pg_temp.u(260001)), 'P4: internal_photographer_verified thấy hồ sơ approved');
select ok(not public.internal_photographer_verified(pg_temp.u(260002)), 'P4: thợ chưa nộp → false');

-- ---------------------------------------------------------------- BR-63: một TK nhận cọc một hồ sơ
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260003));
create temp table s3 as select public.owner_start_verification() r;
grant all on s3 to public;
reset role;
select pg_temp.put(pg_temp.u(260003), (select (r ->> 'verificationId')::uuid from s3), 'front.jpg');
select pg_temp.put(pg_temp.u(260003), (select (r ->> 'verificationId')::uuid from s3), 'selfie.jpg');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260003));
select is(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s3), null) ->> 'ok', 'true', 'thợ C nộp hồ sơ');
set local role service_role;
select is(pg_temp.err(public.admin_decide_verification(pg_temp.vid(pg_temp.u(260003)), 'approve', null, true, 'NGUYEN VAN A', null, 'trùng TK với thợ A', pg_temp.u(260007))),
  'ALREADY_EXISTS', 'cùng bank_fingerprint đã approved → ALREADY_EXISTS (BR-63)');
select is((select status from public.photographer_verifications where owner_id = pg_temp.u(260003)), 'pending', 'hồ sơ C vẫn pending sau lỗi');
select is(public.admin_decide_verification(pg_temp.vid(pg_temp.u(260003)), 'reject', 'DOC_UNCLEAR', false, null, null, 'ảnh mờ', pg_temp.u(260007)) ->> 'status', 'rejected', 'reject → rejected');
select is((select reject_code from public.photographer_verifications where owner_id = pg_temp.u(260003)), 'DOC_UNCLEAR', 'reject_code lưu');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260003));
select is(public.owner_get_verification() ->> 'rejectCode', 'DOC_UNCLEAR', 'thợ thấy rejectCode qua owner_get_verification');
select is((select reject_code from public.photographer_verifications where owner_id = pg_temp.u(260003)), 'DOC_UNCLEAR', 'thợ đọc reject_code qua column grant');

-- ---------------------------------------------------------------- huỷ draft + hạn mã (X18)
select pg_temp.as_user(pg_temp.u(260004));
create temp table s4 as select public.owner_start_verification() r;
grant all on s4 to public;
select is(public.owner_cancel_verification((select (r ->> 'verificationId')::uuid from s4)) ->> 'ok', 'true', 'huỷ draft ok');
select is(public.owner_cancel_verification((select (r ->> 'verificationId')::uuid from s4)) ->> 'ok', 'true', 'huỷ lại (đã expired) idempotent');
reset role;
select is((select status || ':' || (files_purge_after <= now())::text from public.photographer_verifications where id = (select (r ->> 'verificationId')::uuid from s4)),
  'expired:true', 'huỷ → expired + files_purge_after = now()');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260004));
select is(public.owner_get_verification() ->> 'status', null, 'hồ sơ đã huỷ không còn là hồ sơ hiện tại (not_started)');
create temp table s4b as select public.owner_start_verification() r;
grant all on s4b to public;
select is((select r ->> 'ok' from s4b), 'true', 'huỷ draft không tính vào hạn 3 lần/7 ngày; start lại được');
reset role;
update public.photographer_verifications set code_expires_at = now() - interval '1 minute' where id = (select (r ->> 'verificationId')::uuid from s4b);
select pg_temp.put(pg_temp.u(260004), (select (r ->> 'verificationId')::uuid from s4b), 'front.jpg');
select pg_temp.put(pg_temp.u(260004), (select (r ->> 'verificationId')::uuid from s4b), 'selfie.jpg');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260004));
select is(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s4b), null) -> 'codes' ->> 0, 'CODE_EXPIRED', 'mã hết hạn → NOT_ELIGIBLE (CODE_EXPIRED)');
select is(public.owner_get_verification() ->> 'verificationCode', null, 'mã hết hạn không còn trả');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('verification-private', %L)$$,
  pg_temp.u(260004)::text || '/' || (select r ->> 'verificationId' from s4b) || '/front.png'), '42501', null, 'mã hết hạn → không tải thêm tệp');

-- ---------------------------------------------------------------- giới hạn 3 lần nộp / 7 ngày (X8)
reset role;
insert into public.photographer_verifications (owner_id, status, submitted_at, created_at) values
  (pg_temp.u(260005), 'rejected', now() - interval '1 day', now() - interval '1 day'),
  (pg_temp.u(260005), 'rejected', now() - interval '2 days', now() - interval '2 days'),
  (pg_temp.u(260005), 'rejected', now() - interval '3 days', now() - interval '3 days');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260005));
select is(pg_temp.err(public.owner_start_verification()), 'LIMIT_REACHED', '3 lần nộp trong 7 ngày → LIMIT_REACHED');
reset role;
update public.photographer_verifications set submitted_at = now() - interval '9 days' where owner_id = pg_temp.u(260005) and submitted_at < now() - interval '2.5 days';
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260005));
select is(public.owner_start_verification() ->> 'ok', 'true', 'quá 7 ngày được nộp lại');

-- ---------------------------------------------------------------- needs_recheck khi đổi tên chủ TK (BR-63, X7)
select pg_temp.as_user(pg_temp.u(260001));
select is(public.owner_update_bank('970436', '0123456789', 'NGUYEN  VAN A ') ->> 'ok', 'true', 'khác khoảng trắng không phải đổi tên');
reset role;
select is((select status from public.photographer_verifications where owner_id = pg_temp.u(260001)), 'approved', 'vẫn approved khi chỉ khác khoảng trắng');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260001));
select is(public.owner_update_bank('970436', '0123456780', 'NGUYEN VAN A') ->> 'ok', 'true', 'đổi số TK, cùng tên');
reset role;
select is((select status || ':' || (bank_fingerprint is null)::text from public.photographer_verifications where owner_id = pg_temp.u(260001)), 'approved:true',
  'đổi số TK → fingerprint cũ hết hiệu lực, vẫn approved');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260001));
select is(public.owner_update_bank('970436', '0123456780', 'TRAN THI B') ->> 'ok', 'true', 'đổi tên chủ TK');
reset role;
select is((select status from public.photographer_verifications where owner_id = pg_temp.u(260001)), 'needs_recheck', 'đổi tên chủ TK → needs_recheck');
select ok((select recheck_deadline between now() + interval '13 days' and now() + interval '15 days' from public.photographer_verifications where owner_id = pg_temp.u(260001)), 'recheck_deadline = +14 ngày');
select is((select verified_at is not null from public.photographer_public where owner_id = pg_temp.u(260001)), true, 'giữ huy hiệu trong 14 ngày');
select ok(public.internal_photographer_verified(pg_temp.u(260001)), 'needs_recheck vẫn tính là đã xác minh (P4)');
select is((select count(*)::int from public.audit_log where action = 'verification_needs_recheck' and subject_owner_id = pg_temp.u(260001)), 1, 'audit verification_needs_recheck');

-- nộp lại bằng hồ sơ mới → approve thay thế hồ sơ cũ
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260001));
create temp table s1b as select public.owner_start_verification() r;
grant all on s1b to public;
reset role;
select pg_temp.put(pg_temp.u(260001), (select (r ->> 'verificationId')::uuid from s1b), 'front.jpg');
select pg_temp.put(pg_temp.u(260001), (select (r ->> 'verificationId')::uuid from s1b), 'selfie.jpg');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260001));
select is(public.owner_submit_verification((select (r ->> 'verificationId')::uuid from s1b), null) ->> 'ok', 'true', 'nộp lại sau needs_recheck');
reset role;
select is((select count(*)::int from public.moderation_items where subject_type = 'verification' and subject_id = (select (r ->> 'verificationId')::uuid from s1b) and 'RECHECK' = any (flags)), 1, 'hàng chờ có cờ RECHECK');
set local role service_role;
select is(public.admin_decide_verification((select (r ->> 'verificationId')::uuid from s1b), 'approve', null, true, 'TRAN THI B', null, 'đạt lại', pg_temp.u(260007)) ->> 'status', 'approved',
  'approve hồ sơ mới khi còn needs_recheck cũ');
select is((select string_agg(status, ',' order by status) from public.photographer_verifications where owner_id = pg_temp.u(260001) and status in ('approved', 'needs_recheck', 'expired')),
  'approved,expired', 'hồ sơ needs_recheck cũ được thay thế (expired)');

-- ---------------------------------------------------------------- hết hạn needs_recheck → revoked (BR-63)
reset role;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(260001));
select public.owner_update_bank('970436', '0123456780', 'DOI TEN LAI');
reset role;
update public.photographer_verifications set recheck_deadline = now() - interval '1 minute' where owner_id = pg_temp.u(260001) and status = 'needs_recheck';
set local role service_role;
select is(public.system_expire_verification_rechecks(), 1, 'job: needs_recheck quá hạn → 1 hồ sơ');
reset role;
select is((select count(*)::int from public.photographer_verifications where owner_id = pg_temp.u(260001) and status = 'revoked'), 1, 'status = revoked');
select is((select verified_at from public.photographer_public where owner_id = pg_temp.u(260001)), null, 'verified_at = null');
select ok((select 'VERIFIED' = any (blocked_reasons) from public.photographer_public where owner_id = pg_temp.u(260001)), 'listing gỡ vì thiếu VERIFIED');
select ok(not public.internal_photographer_verified(pg_temp.u(260001)), 'revoked không còn tính đã xác minh');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(260001) and kind = 'verification_decided' and payload ->> 'result' = 'revoked'), 1, 'outbox verification_decided (revoked)');
select is(public.system_expire_verification_rechecks(), 0, 'job idempotent');

-- ---------------------------------------------------------------- admin_revoke_verification
set local role service_role;
select is(pg_temp.err(public.admin_revoke_verification(pg_temp.u(260001), 'không còn hồ sơ', pg_temp.u(260007))), 'NOT_FOUND', 'revoke thợ không còn approved → NOT_FOUND');
select throws_ok(format($$select public.admin_revoke_verification(%L, '', %L)$$, pg_temp.u(260001), pg_temp.u(260007)), '22023', null, 'revoke thiếu p_reason → REASON_REQUIRED');
reset role;
update public.photographer_verifications set status = 'approved', verified_name_norm = 'X' where id = (select (r ->> 'verificationId')::uuid from s1b);
update public.photographer_public set verified_at = now() where owner_id = pg_temp.u(260001);
set local role service_role;
select is(public.admin_revoke_verification(pg_temp.u(260001), 'vi phạm điều khoản', pg_temp.u(260007)) ->> 'ok', 'true', 'admin_revoke_verification ok');
reset role;
select is((select status from public.photographer_verifications where id = (select (r ->> 'verificationId')::uuid from s1b)), 'revoked', 'status = revoked (admin)');
select is((select verified_at from public.photographer_public where owner_id = pg_temp.u(260001)), null, 'verified_at = null sau revoke');
select is((select count(*)::int from public.audit_log where action = 'verification_revoked' and actor = 'operator' and actor_id = pg_temp.u(260007)), 1, 'audit verification_revoked');

-- ---------------------------------------------------------------- dọn tệp
update public.photographer_verifications set status = 'draft', created_at = now() - interval '8 days', code_expires_at = now() - interval '1 day',
  files_purge_after = null where id = (select (r ->> 'verificationId')::uuid from s4b);
set local role service_role;
select is(public.system_purge_verification_files() ->> 'expired', '1', 'draft quá 7 ngày → expired');
select ok(public.system_purge_verification_files() -> 'folders' @> jsonb_build_array(jsonb_build_object(
  'id', (select r ->> 'verificationId' from s4b), 'prefix', pg_temp.u(260004)::text || '/' || (select r ->> 'verificationId' from s4b) || '/')),
  'trả thư mục cần xoá cho media-gc');
select lives_ok(format($$select public.system_purge_verification_files(array[%L]::uuid[])$$, (select r ->> 'verificationId' from s4b)), 'p_done chấp nhận mảng uuid');
reset role;
select ok((select files_purged_at is not null and doc_front_path is null from public.photographer_verifications where id = (select (r ->> 'verificationId')::uuid from s4b)), 'files_purged_at ghi sau khi xoá tệp');
set local role service_role;
select is(public.admin_issue_verification_url((select (r ->> 'verificationId')::uuid from s1b), pg_temp.u(260007)) ->> 'ok', 'true', 'hồ sơ chưa xoá tệp vẫn cấp được');
reset role;
update public.photographer_verifications set files_purged_at = now(), doc_front_path = null where id = (select (r ->> 'verificationId')::uuid from s1b);
set local role service_role;
select is(public.admin_issue_verification_url((select (r ->> 'verificationId')::uuid from s1b), pg_temp.u(260007)) ->> 'detail', 'FILES_PURGED', 'tệp đã xoá → NOT_FOUND (FILES_PURGED)');

select * from finish();
rollback;
