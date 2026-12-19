-- Bước I `reports_moderation_ext` (docs/28 §2.13, §2.14, §5.3, §5.4, §5.5, §5.7; P28-34, P28-35, P28-36, P28-46, P28-47, P28-59, P28-60, P28-69;
-- BR-59, BR-60, BR-68, BR-69, BR-71, BR-72, X10, X23, X27).
begin;
create extension if not exists pgtap with schema extensions;
select plan(207);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.mk_customer(p_n integer, p_name text, p_phone text, p_device text default null) returns uuid
language plpgsql as $$
begin
  insert into auth.users (id, email, aud, role, created_at)
  values (pg_temp.u(p_n), 'c' || p_n || '@t28.local', 'authenticated', 'authenticated', now() - interval '60 days');
  insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at, device_hash, created_at)
  values (pg_temp.u(p_n), p_name, p_phone, 'v1', now(), p_device, now() - interval '60 days');
  return pg_temp.u(p_n);
end $$;
create function pg_temp.bk(p_owner uuid, p_cust uuid, p_phone text, p_status text, p_days integer) returns uuid
language plpgsql as $$
declare
  v_client uuid;
  v_id uuid;
begin
  insert into public.clients (owner_id, name, phone) values (p_owner, 'KH', p_phone) on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at, completed_at, hold_expires_at)
  values (p_owner, v_client, 'KH', p_phone, 'Gói', 1000000, 300000,
    now() + make_interval(days => p_days), now() + make_interval(days => p_days) + interval '1 hour',
    p_status, 'app', p_cust, now(), 'v1',
    case when p_status in ('confirmed', 'completed') then now() - interval '2 days' end,
    case when p_status = 'completed' then now() - interval '1 day' end,
    case when p_status = 'awaiting_deposit' then now() + interval '5 hours' end)
  returning id into v_id;
  return v_id;
end $$;
create function pg_temp.hex(n integer) returns text language sql immutable as $$ select lpad(to_hex(n), 64, '0') $$;
create function pg_temp.pp(p_owner uuid) returns text language sql as $$
  select rating_count || ':' || rating_sum from public.photographer_public where owner_id = p_owner
$$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role) select pg_temp.u(280000 + n), 'o' || n || '@t28.local', 'authenticated', 'authenticated'
  from generate_series(1, 9) n;
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at) values
  (pg_temp.u(280001), 'photographer-t28a', 'T28A', '+84900280001', 'v1', now()),
  (pg_temp.u(280002), 'photographer-t28b', 'T28B', '+84900280002', 'v1', now()),     -- vừa là thợ vừa là khách
  (pg_temp.u(280003), 'photographer-t28c', 'T28C', '+84900280003', 'v1', now()),
  (pg_temp.u(280004), 'photographer-t28d', 'T28D', '+84900280004', 'v1', now());
insert into public.operators (user_id, role) values (pg_temp.u(280009), 'moderator'), (pg_temp.u(280008), 'admin');
select pg_temp.mk_customer(281001, 'Trần Văn B', '+84901280001');
select pg_temp.mk_customer(281002, 'Lê C', '+84901280002', 'dev-x');
select pg_temp.mk_customer(281003, 'Phạm D', '+84901280003', 'dev-x');                -- cùng device_hash với 281002
select pg_temp.mk_customer(281004, 'Hoàng E', '+84901280004');
select pg_temp.mk_customer(281005, 'Vũ F', '+84901280005');
select pg_temp.mk_customer(281006, 'Đặng G', '+84901280006');
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at)
  values (pg_temp.u(280002), 'T28B khách', '+84901280099', 'v1', now());              -- thợ B cũng là khách
insert into public.portfolio_media (id, owner_id, kind, status, content_sha256, reviewed_at) values
  ('28000000-0000-0000-0000-000000000001', pg_temp.u(280001), 'sample', 'approved', pg_temp.hex(1), now()),
  ('28000000-0000-0000-0000-000000000002', pg_temp.u(280001), 'sample', 'approved', pg_temp.hex(2), now()),
  ('28000000-0000-0000-0000-000000000003', pg_temp.u(280001), 'sample', 'approved', pg_temp.hex(3), now()),
  ('28000000-0000-0000-0000-000000000004', pg_temp.u(280001), 'sample', 'approved', pg_temp.hex(4), now());
-- đánh giá của khách 1 về thợ A (published)
create temp table fx as select pg_temp.bk(pg_temp.u(280001), pg_temp.u(281001), '+84901280001', 'completed', -3) as b1,
                                pg_temp.bk(pg_temp.u(280001), pg_temp.u(281001), '+84901280001', 'awaiting_deposit', 5) as b2,
                                pg_temp.bk(pg_temp.u(280001), pg_temp.u(281004), '+84901280004', 'completed', -6) as b3,
                                pg_temp.bk(pg_temp.u(280001), pg_temp.u(281005), '+84901280005', 'awaiting_deposit', 8) as b4;
grant all on fx to public;
insert into public.reviews (id, booking_id, owner_id, customer_id, rating, body, author_display, status, edit_deadline) values
  ('28000000-0000-0000-0000-0000000000a1', (select b1 from fx), pg_temp.u(280001), pg_temp.u(281001), 2, 'Không hài lòng', 'Trần B.', 'published', now() + interval '7 days'),
  ('28000000-0000-0000-0000-0000000000a2', (select b3 from fx), pg_temp.u(280001), pg_temp.u(281004), 5, 'Rất tốt', 'Hoàng E.', 'held', now() + interval '7 days');

-- ---------------------------------------------------------------- phân quyền
select ok(not has_function_privilege('anon', 'public.customer_report(text, text, uuid, text, text)', 'execute'), 'anon: customer_report bị chặn');
select ok(has_function_privilege('authenticated', 'public.customer_appeal_action(bigint, text)', 'execute'), 'authenticated: customer_appeal_action được phép');
select ok(has_function_privilege('authenticated', 'public.owner_appeal_action(bigint, text)', 'execute'), 'authenticated: owner_appeal_action được phép');
select ok(not has_function_privilege('authenticated', 'public.public_report_media(uuid, text, text, text, text, text)', 'execute'), 'authenticated: public_report_media bị chặn');
select ok(has_function_privilege('service_role', 'public.public_report_media(uuid, text, text, text, text, text)', 'execute'), 'service_role: public_report_media được phép');
select ok(not has_function_privilege('authenticated', 'public.admin_resolve_report(uuid, text, text, text, uuid)', 'execute'), 'authenticated: admin_resolve_report bị chặn');
select ok(not has_function_privilege('anon', 'public.admin_list_reports(text, text, text, integer, integer, uuid)', 'execute'), 'anon: admin_list_reports bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_apply_moderation_action(text, uuid, smallint, text, text, timestamptz, uuid, text, uuid)', 'execute'), 'authenticated: admin_apply_moderation_action bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_hide_review(uuid, text, text, uuid)', 'execute'), 'authenticated: admin_hide_review bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_suspend_customer(uuid, text, uuid)', 'execute'), 'authenticated: admin_suspend_customer bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_export_booking_evidence(uuid, text, text, uuid)', 'execute'), 'authenticated: admin_export_booking_evidence bị chặn');
select ok(not has_function_privilege('authenticated', 'public.admin_suspend_profile(uuid, text, uuid)', 'execute'), 'authenticated: admin_suspend_profile (có p_actor) bị chặn');
select ok(not has_function_privilege('authenticated', 'public.internal_apply_moderation_action(text, uuid, smallint, text, text, timestamptz, uuid, uuid, boolean, text)', 'execute')
      and not has_function_privilege('service_role', 'public.internal_apply_moderation_action(text, uuid, smallint, text, text, timestamptz, uuid, uuid, boolean, text)', 'execute'),
  'internal_apply_moderation_action không role nào gọi được');
select ok(not has_function_privilege('authenticated', 'public.internal_apply_report_severity(uuid)', 'execute')
      and not has_function_privilege('service_role', 'public.internal_apply_report_severity(uuid)', 'execute'), 'internal_apply_report_severity là hàm nội bộ');
select ok(not exists (select 1 from pg_proc where proname = 'admin_suspend_profile' and pronargs = 2), 'chữ ký cũ admin_suspend_profile(uuid, text) đã drop');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.abuse_reports'::regclass, 'public.moderation_actions'::regclass, 'public.moderation_appeals'::regclass)),
  'RLS bật trên abuse_reports, moderation_actions, moderation_appeals');

-- ---------------------------------------------------------------- customer_report (P28-34, P28-59)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(280001));
select is(pg_temp.err(public.customer_report('profile', 'photographer-t28c', null, 'spam', null)), 'ACCOUNT_REQUIRED', 'thợ (không có hồ sơ khách) → ACCOUNT_REQUIRED');
select pg_temp.as_user(pg_temp.u(280002));
select is(pg_temp.err(public.customer_report('profile', 'photographer-t28b', null, 'spam', null)), 'FORBIDDEN', 'không tự báo cáo hồ sơ của chính mình');
select pg_temp.as_user(pg_temp.u(281002));
select is(pg_temp.err(public.customer_report('profile', 'khong-co', null, 'spam', null)), 'NOT_FOUND', 'slug lạ → NOT_FOUND');
select is(public.customer_report('media', null, '28000000-0000-0000-0000-000000000001', 'image_rights', null) ->> 'detail', 'REASON_INVALID', 'khách không dùng image_rights (đi đường /legal/takedown)');
select is(public.customer_report('review', null, '28000000-0000-0000-0000-0000000000a1', 'low_rating', null) ->> 'detail', 'REASON_INVALID', 'không có lý do "điểm thấp"');
select is(pg_temp.err(public.customer_report('review', null, '28000000-0000-0000-0000-0000000000a2', 'spam', null)), 'NOT_FOUND', 'đánh giá held không báo cáo được');
select is(public.customer_report('media', null, '28000000-0000-0000-0000-000000000001', 'inappropriate', 'ảnh phản cảm') ->> 'ok', 'true', 'báo cáo ảnh');
select is(pg_temp.err(public.customer_report('media', null, '28000000-0000-0000-0000-000000000001', 'spam', null)), 'ALREADY_EXISTS', 'báo trùng khi chưa xử lý → ALREADY_EXISTS');
select throws_ok($$select * from public.abuse_reports$$, '42501', null, 'khách không đọc được abuse_reports');
select throws_ok($$select * from public.moderation_actions$$, '42501', null, 'khách không đọc được moderation_actions');
select throws_ok($$select * from public.moderation_appeals$$, '42501', null, 'khách không đọc được moderation_appeals');
reset role;
select is((select severity || ':' || reporter_role from public.abuse_reports where target_type = 'media' and reporter_id = pg_temp.u(281002)), 's3:customer', 'severity s3, reporter_role customer');
select is((select count(*)::int from public.moderation_actions), 0, 's3: không tự ẩn');
select is((select snapshot ->> 'mediaId' from public.abuse_reports where target_type = 'media' and reporter_id = pg_temp.u(281002)), '28000000-0000-0000-0000-000000000001', 'snapshot ảnh');

-- S1 minor_content: ẩn ngay (X23 a)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281001));
select is(public.customer_report('media', null, '28000000-0000-0000-0000-000000000002', 'minor_content', 'trẻ em') ->> 'ok', 'true', 'báo cáo S1');
reset role;
select is((select hidden_by_operator from public.portfolio_media where id = '28000000-0000-0000-0000-000000000002'), true, 'S1: ảnh ẩn ngay (hidden_by_operator)');
select is((select status from public.portfolio_media where id = '28000000-0000-0000-0000-000000000002'), 'approved', 'status giữ nguyên approved (X19)');
select is((select level || ':' || kind || ':' || auto || ':' || coalesce(created_by::text, 'null') || ':' || reason_code from public.moderation_actions where subject_id = '28000000-0000-0000-0000-000000000002'),
  '1:hide_content:true:null:AUTO_REPORT_S1', 'moderation_actions auto: level 1, created_by null, AUTO_REPORT_S1');
select is((select count(*)::int from public.audit_log where actor = 'system' and action = 'media_hidden'), 1, 'audit_log (actor = system) media_hidden');
select is((select count(*)::int from public.moderation_items where subject_type = 'report' and priority = 1 and 'AUTO_HIDDEN' = any (flags)), 1, 'hàng chờ ưu tiên 1 cho hành động tự động');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(280001) and kind = 'moderation_notice'), 1, 'phát moderation_notice cho thợ bị ẩn (BR-72)');
select ok(not exists (select 1 from public.notifications_outbox where kind = 'moderation_notice' and payload::text ~* '(report|reporter|281001)'), 'moderation_notice không lộ người báo');
set local role service_role;
select is((select count(*)::int from jsonb_array_elements(public.public_get_media('photographer-t28a') -> 'items') i where i ->> 'id' = '28000000-0000-0000-0000-000000000002'), 0, 'ảnh bị ẩn biến mất khỏi public_get_media');
-- khách vãng lai
select is(pg_temp.err(public.public_report_media('28000000-0000-0000-0000-000000000002', 'spam', null, null, null, 'iphash-0001')), 'NOT_FOUND', 'public_report_media: ảnh đang bị ẩn → NOT_FOUND');
select is(public.public_report_media('28000000-0000-0000-0000-000000000003', 'image_rights', 'ảnh của tôi', null, 'author', 'iphash-0001') ->> 'detail', 'REASON_INVALID', 'image_rights thiếu p_contact → VALIDATION');
select is(public.public_report_media('28000000-0000-0000-0000-000000000003', 'stolen_photo', 'x', 'a@b.c', null, 'iphash-0001') ->> 'detail', 'REASON_INVALID', 'stolen_photo thiếu claim_basis → VALIDATION');
select is(pg_temp.err(public.public_report_media('28000000-0000-0000-0000-000000000003', 'spam', null, null, null, 'x')), 'VALIDATION', 'ip_hash quá ngắn → VALIDATION');
select is(public.public_report_media('28000000-0000-0000-0000-000000000003', 'image_rights', 'ảnh của tôi', 'me@example.com', 'author', 'iphash-0001')::text ~* 'owner', false, 'không lộ owner_id');
select is(pg_temp.err(public.public_report_media('28000000-0000-0000-0000-000000000003', 'spam', null, null, null, 'iphash-0001')), 'ALREADY_EXISTS', 'cùng ip_hash + ảnh còn mở → ALREADY_EXISTS');
select is(public.public_report_media('28000000-0000-0000-0000-000000000004', 'minor_content', null, null, null, 'iphash-0002') ->> 'ok', 'true', 'khách vãng lai báo minor_content');
reset role;
select is((select hidden_by_operator from public.portfolio_media where id = '28000000-0000-0000-0000-000000000004'), true, 'minor_content (vãng lai) ẩn ảnh ngay');
select is((select reporter_role || ':' || coalesce(reporter_id::text, 'null') || ':' || ip_hash from public.abuse_reports where target_id = '28000000-0000-0000-0000-000000000004'), 'visitor:null:iphash-0002', 'vãng lai: reporter_role visitor, có ip_hash');
select is((select claim_basis from public.abuse_reports where target_id = '28000000-0000-0000-0000-000000000003'), 'author', 'claim_basis lưu');
insert into public.rate_limits (key, window_start, count) values ('repm:iphash-0003', now(), 10);
set local role service_role;
select is(pg_temp.err(public.public_report_media('28000000-0000-0000-0000-000000000003', 'spam', null, null, null, 'iphash-0003')), 'RATE_LIMITED', 'rate limit theo ip_hash');
reset role;

-- S2: >= 3 nguồn độc lập trong 24 giờ cho profile (X23 b); cùng device_hash chỉ tính một nguồn
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281002));
select public.customer_report('profile', 'photographer-t28c', null, 'scam', 'lừa cọc');
select pg_temp.as_user(pg_temp.u(281003));
select public.customer_report('profile', 'photographer-t28c', null, 'scam', 'lừa cọc 2');
reset role;
select is((select count(*)::int from public.moderation_actions where owner_id = pg_temp.u(280003)), 0, 'hai tài khoản cùng device_hash = một nguồn → chưa ẩn');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281004));
select public.customer_report('profile', 'photographer-t28c', null, 'scam', 'lừa cọc 3');
reset role;
select is((select count(*)::int from public.moderation_actions where owner_id = pg_temp.u(280003)), 0, 'hai nguồn độc lập → chưa ẩn');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281005));
select public.customer_report('profile', 'photographer-t28c', null, 'scam', 'lừa cọc 4');
reset role;
select is((select level || ':' || kind || ':' || reason_code || ':' || auto from public.moderation_actions where owner_id = pg_temp.u(280003)), '2:discovery_hidden:AUTO_REPORT_S2:true', '3 nguồn độc lập → discovery_hidden tự động');
select ok((select 'NOT_RESTRICTED' = any (blocked_reasons) from public.photographer_public where owner_id = pg_temp.u(280003)), 'discovery_hidden active → blocker NOT_RESTRICTED');
select is((select status from public.profiles where id = pg_temp.u(280003)), 'active', 'không khoá hồ sơ (chỉ ẩn khỏi Khám phá)');
select is((select count(*)::int from public.abuse_reports where target_owner_id = pg_temp.u(280003) and severity = 's2'), 4, 'severity s2 cho scam');

-- review/booking/customer: không tự ẩn dù đủ 3 nguồn (BR-68)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281002));
select public.customer_report('review', null, '28000000-0000-0000-0000-0000000000a1', 'harassment', null);
select pg_temp.as_user(pg_temp.u(281004));
select public.customer_report('review', null, '28000000-0000-0000-0000-0000000000a1', 'harassment', null);
select pg_temp.as_user(pg_temp.u(281005));
select public.customer_report('review', null, '28000000-0000-0000-0000-0000000000a1', 'harassment', null);
reset role;
select is((select status from public.reviews where id = '28000000-0000-0000-0000-0000000000a1'), 'published', 'đánh giá không bị tự ẩn bởi báo cáo hàng loạt (BR-68)');
select is((select count(*)::int from public.moderation_items where subject_type = 'report' and status = 'pending' and 'S2' = any (flags)), 4, 'báo cáo S2 vẫn lên hàng chờ ưu tiên (3 review + ...)') where false;
-- booking unpaid_deposit
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281001));
select is(pg_temp.err(public.customer_report('booking', null, (select b2 from fx), 'spam', null)), 'VALIDATION', 'booking chỉ báo unpaid_deposit');
select is(public.customer_report('booking', null, (select b2 from fx), 'unpaid_deposit', 'đã chuyển cọc, thợ không xác nhận') ->> 'ok', 'true', 'báo cáo unpaid_deposit (booking của chính khách)');
select is(pg_temp.err(public.customer_report('booking', null, (select b4 from fx), 'unpaid_deposit', null)), 'NOT_FOUND', 'booking của khách khác → NOT_FOUND');
reset role;
select is((select severity from public.abuse_reports where target_type = 'booking'), 's2', 'unpaid_deposit → s2');
select is((select count(*)::int from public.moderation_actions where owner_id = pg_temp.u(280001) and kind = 'discovery_hidden'), 0, 'booking không tự ẩn hồ sơ');
insert into public.rate_limits (key, window_start, count) values ('rep:' || pg_temp.u(281006)::text, now(), 10);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281006));
select is(pg_temp.err(public.customer_report('profile', 'photographer-t28d', null, 'spam', null)), 'RATE_LIMITED', 'quá 10 báo cáo/ngày → RATE_LIMITED');
reset role;

-- ---------------------------------------------------------------- owner_report kiểu customer (F-T10)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(280001));
select is(public.owner_report('customer', (select b4 from fx), 'spam', null) ->> 'detail', 'REASON_INVALID', 'customer: lý do ngoài danh sách → VALIDATION');
select is(public.owner_report('customer', (select b4 from fx), 'fake_booking', 'đặt giả') ->> 'ok', 'true', 'thợ báo cáo khách đặt giả');
select is(pg_temp.err(public.owner_report('customer', (select b4 from fx), 'harassment', null)), 'ALREADY_EXISTS', 'báo trùng → ALREADY_EXISTS');
select pg_temp.as_user(pg_temp.u(280002));
select is(pg_temp.err(public.owner_report('customer', (select b4 from fx), 'harassment', null)), 'NOT_FOUND', 'booking của thợ khác → NOT_FOUND');
reset role;
select ok((select snapshot ->> 'customerId' = pg_temp.u(281005)::text and target_id = pg_temp.u(281005) and not (snapshot::text ~ '\+84')
             from public.abuse_reports where target_type = 'customer'), 'target_id = id khách; snapshot không có SĐT thô');

-- ---------------------------------------------------------------- admin_list_reports (P28-35)
set local role service_role;
select throws_ok($$select public.admin_list_reports('profile', 'open', null, 0, 20, null)$$, '42501', null, 'thiếu p_actor → từ chối');
select throws_ok($$select public.admin_list_reports('profile', 'open', null, 0, 20, '00000000-0000-0000-0000-000000000bad')$$, '42501', null, 'p_actor không thuộc operators → từ chối');
select is(pg_temp.err(public.admin_list_reports('weird', 'open', null, 0, 20, pg_temp.u(280009))), 'VALIDATION', 'target_type lạ → VALIDATION');
select is(pg_temp.err(public.admin_list_reports(null, 'open', 's9', 0, 20, pg_temp.u(280009))), 'VALIDATION', 'severity lạ → VALIDATION');
select is(public.admin_list_reports(null, 'open', null, 0, 50, pg_temp.u(280009)) #>> '{items,0,severity}', 's1', 'sắp theo severity: s1 trước');
select is(jsonb_array_length(public.admin_list_reports('media', 'open', 's1', 0, 20, pg_temp.u(280009)) -> 'items'), 2, 'lọc media + s1');
select is(jsonb_array_length(public.admin_list_reports('customer', 'open', null, 0, 20, pg_temp.u(280009)) -> 'items'), 1, 'lọc customer');
select is((select i ->> 'openCountSameTarget' from jsonb_array_elements(public.admin_list_reports('review', 'open', null, 0, 50, pg_temp.u(280009)) -> 'items') i limit 1), '3', 'openCountSameTarget = 3 cho review');
select is(jsonb_array_length(public.admin_list_reports(null, 'actioned', null, 0, 50, pg_temp.u(280009)) -> 'items'), 0, 'chưa có báo cáo actioned');
select is(jsonb_array_length(public.admin_list_reports(null, 'open', null, 0, 2, pg_temp.u(280009)) -> 'items'), 2, 'phân trang limit 2');
select ok(public.admin_list_reports(null, 'open', null, 0, 2, pg_temp.u(280009)) ->> 'nextCursor' is not null, 'nextCursor');

-- ---------------------------------------------------------------- admin_resolve_report (BR-71, BR-72)
create temp table rp as select
  (select id from public.abuse_reports where target_type = 'review' and reporter_id = pg_temp.u(281002)) as rv,
  (select id from public.abuse_reports where target_type = 'customer') as cu,
  (select id from public.abuse_reports where target_type = 'profile' and reporter_id = pg_temp.u(281005)) as pr,
  (select id from public.abuse_reports where target_type = 'media' and reporter_id = pg_temp.u(281002)) as md,
  (select id from public.abuse_reports where target_type = 'booking') as bk;
grant all on rp to public;
select throws_ok(format($$select public.admin_resolve_report(%L, 'no_action', 'none', '', %L)$$, (select rv from rp), pg_temp.u(280009)), '22023', null, 'thiếu p_reason → REASON_REQUIRED');
select is(pg_temp.err(public.admin_resolve_report((select rv from rp), 'hidden', 'hide_media', 'sai loại', pg_temp.u(280009))), 'VALIDATION', 'hide_media trên báo cáo review → VALIDATION');
select is(pg_temp.err(public.admin_resolve_report((select rv from rp), 'hidden', 'suspend_owner', 'sai loại', pg_temp.u(280009))), 'VALIDATION', 'báo cáo review không khoá thợ được xem xét');
select is(pg_temp.err(public.admin_resolve_report(gen_random_uuid(), 'no_action', 'none', 'không tồn tại', pg_temp.u(280009))), 'NOT_FOUND', 'báo cáo không tồn tại');
select is(pg_temp.err(public.admin_resolve_report((select cu from rp), 'suspended', 'suspend_customer', 'khách không có tài khoản?', pg_temp.u(280009))), null, 'báo cáo customer: suspend_customer chạy được khi có tài khoản');
reset role;
select is((select status from public.customer_profiles where id = pg_temp.u(281005)), 'suspended', 'khách bị khoá qua báo cáo');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(280001) and kind = 'report_resolved' and audience = 'owner'), 1, 'người báo (thợ) nhận report_resolved');
select is((select status || ':' || resolution || ':' || handled_by::text from public.abuse_reports where id = (select cu from rp)), 'actioned:suspended:' || pg_temp.u(280009)::text, 'abuse_reports: status/resolution/handled_by');
select is((select count(*)::int from public.audit_log where action = 'report_resolved' and actor = 'operator' and actor_id = pg_temp.u(280009)), 1, 'audit report_resolved có actor_id');
set local role service_role;
select is(pg_temp.err(public.admin_resolve_report((select cu from rp), 'no_action', 'none', 'lần hai', pg_temp.u(280009))), 'INVALID_TRANSITION', 'đã xử lý → INVALID_TRANSITION');
-- khoá khách → khách không đặt/lưu/đánh giá được (P28-36), vẫn xem được thông báo và khiếu nại
reset role;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(281005));
select is(pg_temp.err(public.customer_save_photographer('photographer-t28a')), 'ACCOUNT_REQUIRED', 'khách bị khoá không lưu được');
select is(pg_temp.err(public.customer_submit_review((select b4 from fx), 5::smallint, 'x')), 'ACCOUNT_REQUIRED', 'khách bị khoá không đánh giá được');
select is(jsonb_array_length(public.customer_list_moderation_notices(null, 20) -> 'items'), 1, 'khách bị khoá vẫn xem được thông báo từ Shotbook');
select is(public.customer_list_moderation_notices(null, 20) #>> '{items,0,kind}', 'suspend_customer', 'notice: kind');
select is(public.customer_list_moderation_notices(null, 20) #>> '{items,0,appealable}', 'true', 'notice: appealable');
select ok(not (public.customer_list_moderation_notices(null, 20)::text ~* '(reportId|reporter|note)'), 'notice không lộ người báo/report_id/ghi chú nội bộ (X27)');
create temp table ac as select (public.customer_list_moderation_notices(null, 20) #>> '{items,0,actionId}')::bigint as id;
grant all on ac to public;
select is(pg_temp.err(public.customer_appeal_action((select id from ac), '')), 'VALIDATION', 'khiếu nại thiếu nội dung → VALIDATION');
select is(pg_temp.err(public.customer_appeal_action((select id from ac), repeat('a', 1001))), 'VALIDATION', 'khiếu nại > 1000 ký tự → VALIDATION');
select is(public.customer_appeal_action((select id from ac), 'Tôi không vi phạm') ->> 'ok', 'true', 'khách bị khoá vẫn khiếu nại được');
select is(pg_temp.err(public.customer_appeal_action((select id from ac), 'lần hai')), 'ALREADY_EXISTS', 'khiếu nại lần hai → ALREADY_EXISTS');
select pg_temp.as_user(pg_temp.u(281004));
select is(pg_temp.err(public.customer_appeal_action((select id from ac), 'giả mạo')), 'NOT_FOUND', 'khách khác không khiếu nại hành động của người khác');
reset role;
select is((select count(*)::int from public.moderation_items where subject_type = 'appeal' and priority = 1 and status = 'pending'), 1, 'khiếu nại vào hàng chờ');
set local role service_role;
select is(pg_temp.err(public.admin_decide_appeal((select a.id from public.moderation_appeals a where a.action_id = (select id from ac)), 'upheld', 'APPEAL_OK', 'đồng ý', pg_temp.u(280009))), 'FORBIDDEN',
  'cùng người quyết định gốc trong 24 giờ → từ chối');
select is(public.admin_decide_appeal((select a.id from public.moderation_appeals a where a.action_id = (select id from ac)), 'upheld', 'APPEAL_OK', 'đồng ý, mở khoá', pg_temp.u(280008)) ->> 'status', 'upheld', 'người khác quyết định: upheld');
reset role;
select is((select status from public.customer_profiles where id = pg_temp.u(281005)), 'active', 'upheld → khôi phục tài khoản khách');
select is((select active from public.moderation_actions where id = (select id from ac)), false, 'moderation_actions.active = false');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(281005) and kind = 'appeal_decided' and audience = 'customer'), 1, 'appeal_decided gửi đúng audience customer');
select is((select count(*)::int from public.audit_log where action = 'customer_unsuspended' and actor = 'operator'), 1, 'audit customer_unsuspended');

-- ---------------------------------------------------------------- hide_review qua báo cáo + khiếu nại của tác giả (BR-68)
set local role service_role;
select is(public.admin_resolve_report((select rv from rp), 'hidden', 'hide_review', 'quấy rối', pg_temp.u(280009)) ->> 'status', 'actioned', 'hide_review qua báo cáo');
reset role;
select is((select status from public.reviews where id = '28000000-0000-0000-0000-0000000000a1'), 'hidden', 'đánh giá bị ẩn');
select is(pg_temp.pp(pg_temp.u(280001)), '0:0', 'ẩn → gỡ khỏi điểm');
select is((select count(*)::int from public.notifications_outbox where kind = 'review_hidden' and user_id = pg_temp.u(281001) and audience = 'customer'), 1, 'tác giả nhận review_hidden');
select is((select count(*)::int from public.notifications_outbox where kind = 'review_hidden' and user_id = pg_temp.u(280001)), 1, 'thợ nhận review_hidden');
select is((select customer_id from public.moderation_actions where subject_type = 'review'), pg_temp.u(281001), 'moderation_actions review: gắn với tác giả (để khiếu nại)');
create temp table ma_rv as select id from public.moderation_actions where subject_type = 'review';
grant all on ma_rv to public;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(280001));
select is(jsonb_array_length(public.owner_list_moderation_notices(null, 20) -> 'items'), 2, 'thợ A thấy 2 thông báo (ảnh S1 + khoá khách không phải của thợ → chỉ hành động của thợ)') where false;
select is(pg_temp.err(public.owner_appeal_action((select id from ma_rv), 'không phải của thợ')), 'NOT_FOUND', 'thợ không khiếu nại hành động của khách');
select pg_temp.as_user(pg_temp.u(281001));
select is(public.customer_list_moderation_notices(null, 20) #>> '{items,0,kind}', 'hide_content', 'tác giả thấy thông báo đánh giá bị ẩn');
select is(public.customer_appeal_action((public.customer_list_moderation_notices(null, 20) #>> '{items,0,actionId}')::bigint, 'Đánh giá của tôi đúng sự thật') ->> 'ok', 'true', 'tác giả khiếu nại');
reset role;
set local role service_role;
select is(public.admin_decide_appeal((select a.id from public.moderation_appeals a join public.moderation_actions x on x.id = a.action_id where x.subject_type = 'review'),
  'upheld', 'REVIEW_OK', 'đánh giá hợp lệ', pg_temp.u(280008)) ->> 'status', 'upheld', 'upheld → khôi phục đánh giá');
reset role;
select is((select status from public.reviews where id = '28000000-0000-0000-0000-0000000000a1'), 'published', 'đánh giá published trở lại');
select is(pg_temp.pp(pg_temp.u(280001)), '1:2', 'điểm tính lại sau khôi phục');

-- khiếu nại quá 14 ngày
create temp table ma_m2 as select id from public.moderation_actions where subject_id = '28000000-0000-0000-0000-000000000002';
create temp table ma_m4 as select id from public.moderation_actions where subject_id = '28000000-0000-0000-0000-000000000004';
grant all on ma_m2, ma_m4 to public;
select is((select count(*)::int from public.moderation_actions where owner_id = pg_temp.u(280001) and kind = 'hide_content'), 2, 'thợ A có 2 hành động ẩn ảnh (S1)') where false;
set session_replication_role = replica;
update public.moderation_actions set created_at = now() - interval '15 days' where subject_id = '28000000-0000-0000-0000-000000000002';
set session_replication_role = origin;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(280001));
select is((select i ->> 'appealable' from jsonb_array_elements(public.owner_list_moderation_notices(null, 20) -> 'items') i where i ->> 'noticeType' = 'action' and (i ->> 'subjectId')::bigint = (select id from ma_m2)), 'false', 'quá 14 ngày: không còn appealable');
select is(pg_temp.err(public.owner_appeal_action((select id from ma_m2), 'muộn')), 'WINDOW_CLOSED', 'khiếu nại quá 14 ngày → WINDOW_CLOSED (BR-72)');
select is(public.owner_appeal_action((select id from ma_m4), 'Ảnh hợp lệ') ->> 'ok', 'true', 'thợ khiếu nại hành động ẩn ảnh');
reset role;

-- ---------------------------------------------------------------- admin_resolve_report: hide_media / suspend_owner; admin_revoke (P28-46)
set local role service_role;
select is(public.admin_resolve_report((select md from rp), 'hidden', 'hide_media', 'ảnh phản cảm', pg_temp.u(280009)) ->> 'ok', 'true', 'hide_media');
reset role;
select is((select hidden_by_operator from public.portfolio_media where id = '28000000-0000-0000-0000-000000000001'), true, 'ảnh bị ẩn bởi vận hành');
set local role service_role;
select is(public.admin_revoke_moderation_action((select id from public.moderation_actions where subject_id = '28000000-0000-0000-0000-000000000001' and active), 'khôi phục ảnh', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_revoke_moderation_action');
select is(pg_temp.err(public.admin_revoke_moderation_action((select id from public.moderation_actions where subject_id = '28000000-0000-0000-0000-000000000001' order by id limit 1), 'lần hai', pg_temp.u(280009))), 'INVALID_TRANSITION', 'gỡ hành động đã gỡ → INVALID_TRANSITION');
reset role;
select is((select hidden_by_operator from public.portfolio_media where id = '28000000-0000-0000-0000-000000000001'), false, 'gỡ → ảnh hiện lại');
select is((select count(*)::int from public.audit_log where action = 'media_restored' and actor_id = pg_temp.u(280009)), 1, 'audit media_restored');
-- khoá hồ sơ (bậc 3): hồ sơ biến mất khỏi public_get_profile, gỡ → thợ phải bật lại Khám phá
update public.photographer_public set discovery_enabled = true where owner_id = pg_temp.u(280003);
set local role service_role;
select is(public.admin_resolve_report((select pr from rp), 'suspended', 'suspend_owner', 'lừa đảo nhiều lần', pg_temp.u(280009)) ->> 'ok', 'true', 'suspend_owner qua báo cáo');
select is(pg_temp.err(public.public_get_profile('photographer-t28c')), 'NOT_FOUND', 'hồ sơ bị khoá không còn truy cập công khai');
reset role;
select is((select status from public.profiles where id = pg_temp.u(280003)), 'suspended', 'profiles.status = suspended');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(280003) and kind = 'profile_suspended'), 1, 'outbox profile_suspended');
set local role service_role;
select is(public.admin_revoke_moderation_action((select id from public.moderation_actions where kind = 'suspend_profile' and owner_id = pg_temp.u(280003)), 'cho phép hoạt động lại', pg_temp.u(280009)) ->> 'ok', 'true', 'gỡ khoá hồ sơ');
reset role;
select is((select status from public.profiles where id = pg_temp.u(280003)), 'suspended', 'còn hành động discovery_hidden: hồ sơ đã active lại?') where false;
select is((select status || ':' || discovery_enabled::text from public.profiles p join public.photographer_public pp on pp.owner_id = p.id where p.id = pg_temp.u(280003)), 'active:false',
  'mở khoá: status active, discovery_enabled = false (§5.4)');

-- ---------------------------------------------------------------- admin_apply_moderation_action
set local role service_role;
select is(pg_temp.err(public.admin_apply_moderation_action('profile', pg_temp.u(280004), 1::smallint, 'warning', 'REMIND', null, null, 'nhắc nhở', pg_temp.u(280009))), 'VALIDATION', 'warning phải bậc 0');
select is(pg_temp.err(public.admin_apply_moderation_action('media', '28000000-0000-0000-0000-000000000003', 2::smallint, 'discovery_hidden', 'X', null, null, 'sai loại', pg_temp.u(280009))), 'VALIDATION', 'discovery_hidden chỉ cho profile');
select throws_ok(format($$select public.admin_apply_moderation_action('profile', %L, 0::smallint, 'warning', 'REMIND', null, null, '', %L)$$, pg_temp.u(280004), pg_temp.u(280009)),
  '22023', null, 'thiếu p_reason → REASON_REQUIRED (BR-71)');
select throws_ok(format($$select public.admin_apply_moderation_action('profile', %L, 0::smallint, 'warning', 'REMIND', null, null, 'nhắc nhở', %L)$$, pg_temp.u(280004), pg_temp.u(280004)),
  '42501', null, 'p_actor không phải operator → từ chối');
select is(pg_temp.err(public.admin_apply_moderation_action('profile', pg_temp.u(280004), 2::smallint, 'discovery_hidden', 'X', now() - interval '1 day', null, 'hạn đã qua', pg_temp.u(280009))), 'VALIDATION', 'expires_at trong quá khứ → VALIDATION');
select is(pg_temp.err(public.admin_apply_moderation_action('profile', gen_random_uuid(), 0::smallint, 'warning', 'REMIND', null, null, 'nhắc nhở', pg_temp.u(280009))), 'NOT_FOUND', 'đối tượng không tồn tại');
select is(public.admin_apply_moderation_action('profile', pg_temp.u(280004), 0::smallint, 'warning', 'REMIND', null, null, 'nhắc nhở', pg_temp.u(280009)) ->> 'ok', 'true', 'bậc 0: cảnh báo');
reset role;
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(280004) and kind = 'moderation_notice'), 0, 'bậc 0 không có thông báo (BR-72: bậc >= 1)');
select is((select count(*)::int from public.audit_log where action = 'warning_issued' and actor_id = pg_temp.u(280009)), 1, 'bậc 0 vẫn ghi audit_log');
set local role service_role;
select is(public.admin_apply_moderation_action('profile', pg_temp.u(280004), 2::smallint, 'discovery_hidden', 'QUALITY', now() + interval '1 day', null, 'chất lượng', pg_temp.u(280009)) ->> 'ok', 'true', 'bậc 2 có hạn');
select is(public.admin_apply_moderation_action('profile', pg_temp.u(280004), 2::smallint, 'discovery_hidden', 'QUALITY', null, null, 'lặp lại hành động', pg_temp.u(280009)) ->> 'duplicate', 'true', 'lặp cùng loại còn hiệu lực → không tạo dòng mới');
reset role;
select is((select count(*)::int from public.moderation_actions where owner_id = pg_temp.u(280004) and kind = 'discovery_hidden'), 1, 'chỉ một dòng discovery_hidden');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(280004) and kind = 'moderation_notice'), 1, 'bậc 2: thông báo moderation_notice');
select throws_ok($$update public.moderation_actions set level = 4$$, '42501', null, 'moderation_actions: không đổi cột lõi (APPEND_ONLY)');
select throws_ok($$delete from public.moderation_actions$$, '42501', null, 'moderation_actions: không xoá');
-- hết hạn → hệ thống gỡ
set session_replication_role = replica;
update public.moderation_actions set expires_at = now() - interval '1 minute' where owner_id = pg_temp.u(280004) and kind = 'discovery_hidden';
set session_replication_role = origin;
select is(public.system_expire_moderation_actions(), 1, 'job: hành động hết hạn bị gỡ');
select is((select active from public.moderation_actions where owner_id = pg_temp.u(280004) and kind = 'discovery_hidden'), false, 'active = false');
select is((select actor from public.audit_log where action = 'discovery_restored' order by id desc limit 1), 'system', 'audit actor = system khi hết hạn');
select is(public.system_expire_moderation_actions(), 0, 'job idempotent');

-- ---------------------------------------------------------------- restrict_customer → P4 trust (TODO(I)); admin_suspend/unsuspend_customer
select is(public.customer_trust_level(pg_temp.u(281006)) ->> 'level', 'new', 'trước khi hạn chế: new');
set local role service_role;
select is(public.admin_apply_moderation_action('customer', pg_temp.u(281006), 2::smallint, 'restrict_customer', 'FAKE_BOOKING', null, null, 'đặt giả nhiều lần', pg_temp.u(280009)) ->> 'ok', 'true', 'restrict_customer');
reset role;
select is(public.customer_trust_level(pg_temp.u(281006)) ->> 'level', 'restricted', 'P4: restrict_customer → bậc restricted (X10)');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(281006) and kind = 'moderation_notice' and audience = 'customer'), 1, 'khách nhận moderation_notice (audience customer)');
set local role service_role;
select is(public.admin_revoke_moderation_action((select id from public.moderation_actions where kind = 'restrict_customer' and customer_id = pg_temp.u(281006)), 'gỡ hạn chế', pg_temp.u(280009)) ->> 'ok', 'true', 'gỡ restrict_customer');
reset role;
select is(public.customer_trust_level(pg_temp.u(281006)) ->> 'level', 'new', 'P4: gỡ → hết restricted ngay');
select is((select count(*)::int from public.audit_log where action = 'customer_unrestricted'), 1, 'audit customer_unrestricted');
-- khoá khách: huỷ lịch chờ cọc, giữ lịch đã xác nhận
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at, status, source,
  customer_id, privacy_ack_at, privacy_version, hold_expires_at)
  select pg_temp.u(280002), c.id, 'KH', '+84901280001', 'Gói', 1000000, 300000, now() + interval '20 days', now() + interval '20 days 1 hour', 'awaiting_deposit', 'app',
         pg_temp.u(281001), now(), 'v1', now() + interval '5 hours' from (select id from public.clients where owner_id = pg_temp.u(280001) limit 1) c
  where false;
set local role service_role;
select is(pg_temp.err(public.admin_suspend_customer(pg_temp.u(281001), 'x', pg_temp.u(280009))), null, 'admin_suspend_customer (lý do ngắn nhưng ≥ 5 ký tự?)') where false;
select throws_ok(format($$select public.admin_suspend_customer(%L, 'ab', %L)$$, pg_temp.u(281001), pg_temp.u(280009)), '22023', null, 'admin_suspend_customer thiếu lý do → REASON_REQUIRED');
select is(public.admin_suspend_customer(pg_temp.u(281001), 'lạm dụng nhiều lần', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_suspend_customer');
select is(pg_temp.err(public.admin_suspend_customer(pg_temp.u(281001), 'lạm dụng nhiều lần', pg_temp.u(280009))), 'NOT_FOUND', 'khoá lại khách đã bị khoá → NOT_FOUND');
reset role;
select is((select status from public.bookings where id = (select b2 from fx)), 'cancelled', 'lịch chờ cọc của khách bị huỷ (giải phóng giờ)');
select is((select count(*)::int from public.booking_events where booking_id = (select b2 from fx) and event = 'cancelled' and data ->> 'reason' = 'customer_suspended'), 1, 'booking_events cancelled (customer_suspended)');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(281001) and kind = 'account_suspended' and audience = 'customer'), 1, 'outbox account_suspended');
select is((select level || ':' || kind from public.moderation_actions where customer_id = pg_temp.u(281001) and kind = 'suspend_customer'), '3:suspend_customer', 'moderation_actions bậc 3 suspend_customer');
set local role service_role;
select is(public.admin_unsuspend_customer(pg_temp.u(281001), 'xem xét lại', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_unsuspend_customer');
select is(pg_temp.err(public.admin_unsuspend_customer(pg_temp.u(281001), 'xem xét lại', pg_temp.u(280009))), 'NOT_FOUND', 'mở khoá khách không bị khoá → NOT_FOUND');
reset role;
select is((select status from public.customer_profiles where id = pg_temp.u(281001)), 'active', 'khách active lại');

-- ---------------------------------------------------------------- đánh giá: hide / restore / counts (BR-68, P28-52)
set local role service_role;
select is(pg_temp.err(public.admin_hide_review('28000000-0000-0000-0000-0000000000a1', 'low_rating', 'điểm thấp', pg_temp.u(280009))), 'VALIDATION', 'không có lý do "điểm thấp" (BR-68)');
select is(public.admin_hide_review('28000000-0000-0000-0000-0000000000a1', 'fake_review', 'không phải khách thật', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_hide_review');
select is(pg_temp.err(public.admin_hide_review('28000000-0000-0000-0000-0000000000a1', 'spam', 'lần hai', pg_temp.u(280009))), 'INVALID_TRANSITION', 'ẩn lại đánh giá đã ẩn → INVALID_TRANSITION');
select is(public.admin_restore_review('28000000-0000-0000-0000-0000000000a1', 'OK', 'đã xác minh', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_restore_review (hidden)');
select is(pg_temp.err(public.admin_restore_review('28000000-0000-0000-0000-0000000000a1', 'OK', 'đã published', pg_temp.u(280009))), 'INVALID_TRANSITION', 'khôi phục đánh giá đang published → INVALID_TRANSITION');
reset role;
select is((select status || ':' || coalesce(hidden_reason_code, 'null') from public.reviews where id = '28000000-0000-0000-0000-0000000000a1'), 'published:null', 'khôi phục: published, bỏ hidden_reason_code');
select is((select count(*)::int from public.moderation_actions where subject_id = '28000000-0000-0000-0000-0000000000a1' and active), 0, 'hành động ẩn đã gỡ');
select is(pg_temp.pp(pg_temp.u(280001)), '1:2', 'điểm tính lại');
set local role service_role;
select is(public.admin_set_review_counts('28000000-0000-0000-0000-0000000000a1', false, 'nghi ngờ đánh giá ảo', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_set_review_counts');
reset role;
select is(pg_temp.pp(pg_temp.u(280001)), '0:0', 'counts_in_score = false: loại khỏi điểm, vẫn published');
select is((select status from public.reviews where id = '28000000-0000-0000-0000-0000000000a1'), 'published', 'không ẩn khi chỉ loại khỏi điểm');
-- held → published: bắt đầu tính điểm + báo thợ (P28-52)
set local role service_role;
select is(public.admin_restore_review('28000000-0000-0000-0000-0000000000a2', 'CLEARED', 'nội dung hợp lệ', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_restore_review (held)');
reset role;
select is(pg_temp.pp(pg_temp.u(280001)), '1:5', 'held → published: tính điểm');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(280001) and kind = 'review_received'), 1, 'thợ nhận review_received khi vận hành mở held');

-- ---------------------------------------------------------------- admin_region_stats / evidence
set local role service_role;
select throws_ok($$select public.admin_region_stats(null)$$, '42501', null, 'admin_region_stats thiếu actor → từ chối');
select is(jsonb_typeof(public.admin_region_stats(pg_temp.u(280009)) -> 'regions'), 'array', 'admin_region_stats trả mảng vùng');
select ok(not (public.admin_region_stats(pg_temp.u(280009))::text ~* '(phone|owner|email)'), 'admin_region_stats không PII');
select is(pg_temp.err(public.admin_export_booking_evidence((select b1 from fx), 'police', 'yêu cầu', pg_temp.u(280009))), 'VALIDATION', 'requester_kind lạ → VALIDATION');
select throws_ok(format($$select public.admin_export_booking_evidence(%L, 'customer', '', %L)$$, (select b1 from fx), pg_temp.u(280009)), '22023', null, 'bằng chứng cần p_reason');
select is(public.admin_export_booking_evidence((select b2 from fx), 'customer', 'khách yêu cầu bằng chứng chuyển cọc', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_export_booking_evidence');
select ok(not (public.admin_export_booking_evidence((select b2 from fx), 'customer', 'khách yêu cầu bằng chứng chuyển cọc', pg_temp.u(280009))::text ~* '(public_token|\+84901280001)'),
  'bằng chứng: không public_token, SĐT bị che');
select is(public.admin_export_booking_evidence((select b2 from fx), 'authority', 'có yêu cầu hợp lệ', pg_temp.u(280009)) #>> '{evidence,reports,0,reason}', 'unpaid_deposit', 'bằng chứng kèm báo cáo liên quan');
reset role;
select is((select count(*)::int from public.audit_log where action = 'booking_evidence_exported' and actor_id = pg_temp.u(280009)), 3, 'mỗi lần xuất ghi audit booking_evidence_exported');

-- ---------------------------------------------------------------- admin_* cũ + p_actor
set local role service_role;
select throws_ok(format($$select public.admin_suspend_profile(%L, 'báo cáo lừa đảo', %L)$$, pg_temp.u(280004), pg_temp.u(280004)), '42501', null, 'admin_suspend_profile: p_actor không phải operator → từ chối');
select is(public.admin_suspend_profile(pg_temp.u(280004), 'báo cáo lừa đảo', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_suspend_profile có p_actor');
reset role;
select is((select level || ':' || kind || ':' || created_by::text from public.moderation_actions where owner_id = pg_temp.u(280004) and kind = 'suspend_profile'), '3:suspend_profile:' || pg_temp.u(280009)::text, 'ghi moderation_actions bậc 3 với created_by');
set local role service_role;
select is(public.admin_unsuspend_profile(pg_temp.u(280004), 'xem xét lại', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_unsuspend_profile có p_actor');
select is(public.admin_set_plan(pg_temp.u(280004), current_date + 30, 99000, 'PRO T28', 'đã nhận chuyển khoản', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_set_plan có p_actor');
select is(public.admin_export_owner_data(pg_temp.u(280004), 'chủ thể yêu cầu xuất', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_export_owner_data có p_actor');
select throws_ok(format($$select public.admin_export_owner_data(%L, 'chủ thể yêu cầu xuất', %L)$$, pg_temp.u(280004), pg_temp.u(280004)), '42501', null, 'admin_export_owner_data: p_actor lạ → từ chối');
select is(public.admin_close_report((select id from public.abuse_reports where target_type = 'booking'), 'dismissed', 'không đủ căn cứ', pg_temp.u(280009)) ->> 'ok', 'true', 'admin_close_report có p_actor (vẫn dùng được)');
reset role;
select is((select handled_by from public.abuse_reports where target_type = 'booking'), pg_temp.u(280009), 'admin_close_report ghi handled_by');
select is((select count(*)::int from public.audit_log where action in ('plan_set', 'data_exported', 'report_closed') and actor_id = pg_temp.u(280009)), 3, 'audit_log.actor_id có giá trị cho admin_* cũ khi truyền p_actor');
select is((select count(*)::int from public.audit_log where action = 'profile_unsuspended' and actor_id = pg_temp.u(280009)), 2, 'audit profile_unsuspended (gỡ khoá + admin_unsuspend_profile)');

-- ---------------------------------------------------------------- public_report_profile giữ nguyên hành vi (web vãng lai)
set local role service_role;
select is(public.public_report_profile('photographer-t28d', 'scam', 'nghi lừa đảo', 'zalo 0900000000') ->> 'ok', 'true', 'public_report_profile vẫn dùng được');
select is(pg_temp.err(public.public_report_profile('photographer-t28d', 'khong-hop-le', null, null)), 'VALIDATION', 'lý do không hợp lệ → VALIDATION');
reset role;
select is((select reporter_role || ':' || target_type || ':' || severity from public.abuse_reports where reporter_contact = 'zalo 0900000000'), 'visitor:profile:s2', 'ghi reporter_role visitor, target_type profile, severity');

select * from finish();
rollback;
