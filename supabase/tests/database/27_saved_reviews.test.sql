-- Bước F `saved_and_reviews` (docs/28 §2.10, §2.11, §5.3, §5.4, §5.5; P28-19..P28-22, P28-34, P28-52, P28-55, P28-60; BR-66..BR-70, D6, X15, X20, X24).
begin;
create extension if not exists pgtap with schema extensions;
select plan(170);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.mk_customer(p_n integer, p_name text, p_phone text, p_age_days integer default 60, p_device text default null) returns uuid
language plpgsql as $$
begin
  insert into auth.users (id, email, aud, role, created_at)
  values (pg_temp.u(p_n), 'c' || p_n || '@t27.local', 'authenticated', 'authenticated', now() - make_interval(days => p_age_days));
  insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at, device_hash, created_at)
  values (pg_temp.u(p_n), p_name, p_phone, 'v1', now(), p_device, now() - make_interval(days => p_age_days));
  return pg_temp.u(p_n);
end $$;
-- booking quá khứ: kết thúc cách đây p_days ngày (mỗi thợ dùng p_days khác nhau cho lịch `confirmed` để khỏi trùng giờ)
create function pg_temp.bk(p_owner uuid, p_cust uuid, p_phone text, p_status text, p_days integer, p_confirmed boolean default true,
                           p_completed_days integer default null, p_marked boolean default false, p_source text default 'app') returns uuid
language plpgsql as $$
declare
  v_client uuid;
  v_id uuid;
begin
  insert into public.clients (owner_id, name, phone) values (p_owner, 'KH', p_phone) on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at, completed_at, shoot_marked_by_customer_at)
  values (p_owner, v_client, 'KH', p_phone, 'Gói', 1000000, 300000,
    now() - make_interval(days => p_days) - interval '1 hour', now() - make_interval(days => p_days),
    p_status, p_source, case when p_source = 'app' then p_cust end, now(), 'v1',
    case when p_confirmed then now() - make_interval(days => p_days + 1) end,
    case when p_completed_days is not null then now() - make_interval(days => p_completed_days) end,
    case when p_marked then now() - interval '1 day' end)
  returning id into v_id;
  return v_id;
end $$;
-- đánh giá chèn thẳng (superuser) cho dữ liệu điểm
create function pg_temp.rv(p_owner uuid, p_booking uuid, p_rating integer, p_status text default 'published') returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  insert into public.reviews (booking_id, owner_id, customer_id, rating, body, author_display, status, edit_deadline)
  values (p_booking, p_owner, null, p_rating, 'Tốt', 'Khách A.', p_status, now() + interval '7 days') returning id into v_id;
  return v_id;
end $$;
create function pg_temp.pp(p_owner uuid) returns text language sql as $$
  select rating_count || ':' || rating_sum from public.photographer_public where owner_id = p_owner
$$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role) select pg_temp.u(270000 + n), 'o' || n || '@t27.local', 'authenticated', 'authenticated'
  from generate_series(1, 7) n;
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at) values
  (pg_temp.u(270001), 'photographer-t27a', 'T27A', '+84900270001', 'v1', now()),
  (pg_temp.u(270002), 'photographer-t27b', 'T27B', '+84900270002', 'v1', now()),
  (pg_temp.u(270004), 'photographer-t27d', 'T27D', '+84900270004', 'v1', now()),
  (pg_temp.u(270005), 'photographer-t27e', 'T27E', '+84900270005', 'v1', now()),
  (pg_temp.u(270006), 'photographer-t27f', 'T27F', '+84900270006', 'v1', now()),
  (pg_temp.u(270007), 'photographer-t27g', 'T27G', '+84900270007', 'v1', now());
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at, status) values
  (pg_temp.u(270003), 'photographer-t27c', 'T27C', '+84900270003', 'v1', now(), 'suspended');
select pg_temp.mk_customer(271001, 'Trần Văn B', '+84901270001');
select pg_temp.mk_customer(271002, 'Lê Thị C', '+84901270002');
select pg_temp.mk_customer(271003, 'Phạm D', '+84900270001');                    -- cùng SĐT với thợ A → tự đánh giá
select pg_temp.mk_customer(271004, 'Khách Mới', '+84901270004', 1);              -- tài khoản mới (< 7 ngày)
select pg_temp.mk_customer(271005, 'Hoàng E', '+84901270005', 60, 'dev-same');
select pg_temp.mk_customer(271006, 'Vũ F', '+84901270006', 60, 'dev-same');

-- ---------------------------------------------------------------- phân quyền / RLS
select ok(not has_function_privilege('anon', 'public.customer_submit_review(uuid, smallint, text, text)', 'execute'), 'anon: customer_submit_review bị chặn');
select ok(has_function_privilege('authenticated', 'public.customer_submit_review(uuid, smallint, text, text)', 'execute'), 'authenticated: customer_submit_review được phép');
select ok(not has_function_privilege('anon', 'public.owner_reply_review(uuid, text)', 'execute'), 'anon: owner_reply_review bị chặn');
select ok(not has_function_privilege('authenticated', 'public.public_get_reviews(text, integer, integer)', 'execute'), 'authenticated: public_get_reviews bị chặn');
select ok(has_function_privilege('service_role', 'public.public_get_reviews(text, integer, integer)', 'execute'), 'service_role: public_get_reviews được phép');
select ok(not has_function_privilege('authenticated', 'public.review_eligible(uuid, uuid)', 'execute'), 'authenticated: review_eligible (internal) bị chặn');
select ok(not has_function_privilege('service_role', 'public.review_eligible(uuid, uuid)', 'execute'), 'service_role: review_eligible (internal) bị chặn');
select ok(not has_function_privilege('authenticated', 'public.system_scan_review_risk()', 'execute'), 'authenticated: system_scan_review_risk bị chặn');
select ok(not has_function_privilege('authenticated', 'public.system_enqueue_review_prompts()', 'execute'), 'authenticated: system_enqueue_review_prompts bị chặn');
select ok(not has_function_privilege('authenticated', 'public.system_recompute_ratings()', 'execute'), 'authenticated: system_recompute_ratings bị chặn');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.saved_photographers'::regclass, 'public.reviews'::regclass, 'public.review_edits'::regclass)),
  'RLS bật trên saved_photographers, reviews, review_edits');

-- ---------------------------------------------------------------- đã lưu (P28-19)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(270004));          -- thợ, không có customer_profiles
select is(pg_temp.err(public.customer_save_photographer('photographer-t27a')), 'ACCOUNT_REQUIRED', 'thợ (không có hồ sơ khách) gọi customer_* → ACCOUNT_REQUIRED');
select pg_temp.as_user(pg_temp.u(271001));
select is(public.customer_save_photographer('photographer-t27a') ->> 'saved', 'true', 'lưu thợ');
select is(public.customer_save_photographer('photographer-t27a') ->> 'ok', 'true', 'lưu lại: idempotent');
select is((select count(*)::int from public.saved_photographers), 1, 'chỉ một dòng sau khi lưu hai lần');
select is(pg_temp.err(public.customer_save_photographer('photographer-t27c')), 'NOT_FOUND', 'thợ suspended → NOT_FOUND');
select is(pg_temp.err(public.customer_save_photographer('khong-co-slug')), 'NOT_FOUND', 'slug lạ → NOT_FOUND');
select is(public.customer_save_photographer('photographer-t27b') ->> 'ok', 'true', 'lưu thợ thứ hai');
select is(public.customer_save_photographer('photographer-t27d') ->> 'ok', 'true', 'lưu thợ thứ ba');
select is(jsonb_array_length(public.customer_get_saved_ids() -> 'slugs'), 3, 'customer_get_saved_ids trả 3 slug');
select is(jsonb_array_length(public.customer_list_saved(null, 2) -> 'items'), 2, 'list_saved: trang 1 có 2 mục');
select is(public.customer_list_saved(null, 2) ->> 'hasMore', 'true', 'list_saved: hasMore');
select is(jsonb_array_length(public.customer_list_saved(public.customer_list_saved(null, 2) -> 'nextCursor', 2) -> 'items'), 1, 'list_saved: trang 2 có 1 mục');
select ok(not (public.customer_list_saved(null, 20)::text ~* '(phone|owner_id|bank|"ownerId")'), 'list_saved không lộ SĐT/owner_id/tài khoản');
select throws_ok($$insert into public.saved_photographers (customer_id, owner_id) values ('00000000-0000-0000-0000-000000271001', '00000000-0000-0000-0000-000000270006')$$,
  '42501', null, 'khách không ghi trực tiếp saved_photographers');
select pg_temp.as_user(pg_temp.u(271002));
select is((select count(*)::int from public.saved_photographers), 0, 'khách khác không thấy đã lưu của người khác');
select pg_temp.as_user(pg_temp.u(270001));
select is((select count(*)::int from public.saved_photographers), 0, 'thợ không đọc được saved_photographers (không lộ ai lưu)');
select pg_temp.as_user(pg_temp.u(271001));
select is(public.customer_unsave_photographer('photographer-t27d') ->> 'ok', 'true', 'bỏ lưu');
select is(public.customer_unsave_photographer('photographer-t27d') ->> 'ok', 'true', 'bỏ lưu lại: idempotent');
reset role;
update public.profiles set status = 'suspended' where id = pg_temp.u(270002);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271001));
select is(jsonb_array_length(public.customer_list_saved(null, 20) -> 'items'), 1, 'thợ bị khoá ẩn khỏi danh sách đã lưu');
reset role;
update public.profiles set status = 'active' where id = pg_temp.u(270002);
-- giới hạn 200
insert into auth.users (id, email, aud, role) select pg_temp.u(272000 + n), 'x' || n || '@t27.local', 'authenticated', 'authenticated' from generate_series(1, 200) n;
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at)
  select pg_temp.u(272000 + n), 'bulk-t27-' || n, 'B' || n, 'v1', now() from generate_series(1, 200) n;
insert into public.saved_photographers (customer_id, owner_id)
  select pg_temp.u(271002), pg_temp.u(272000 + n) from generate_series(1, 200) n;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271002));
select is(pg_temp.err(public.customer_save_photographer('photographer-t27a')), 'LIMIT_REACHED', 'đã lưu đủ 200 → LIMIT_REACHED');
select is(public.customer_save_photographer('bulk-t27-1') ->> 'ok', 'true', 'lưu lại thợ đã lưu khi đủ 200 vẫn ok (idempotent)');
reset role;
delete from public.saved_photographers where customer_id = pg_temp.u(271002);

-- ---------------------------------------------------------------- review_eligible từng điều kiện (P28-20, BR-66, X24)
-- thợ A (270001), khách 1 (271001). Lịch `confirmed` dùng mốc ngày khác nhau để không trùng giờ.
create temp table bk (name text primary key, id uuid);
grant all on bk to public;
insert into bk values
  ('ok',        pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'completed', 2, true, 2)),
  ('public',    pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'completed', 3, true, 3, false, 'public')),
  ('notdone',   pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'confirmed', 5, true)),
  ('noconfirm', pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'completed', 6, false, 6)),
  ('window',    pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'completed', 40, true, 40)),
  ('latedone',  pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'completed', 45, true, 5)),
  ('marked',    pg_temp.bk(pg_temp.u(270001), pg_temp.u(271001), '+84901270001', 'confirmed', 9, true, null, true)),
  ('other',     pg_temp.bk(pg_temp.u(270001), pg_temp.u(271002), '+84901270002', 'completed', 12, true, 12)),
  ('self',      pg_temp.bk(pg_temp.u(270001), pg_temp.u(271003), '+84900270001', 'completed', 14, true, 14)),
  ('inactive',  pg_temp.bk(pg_temp.u(270003), pg_temp.u(271001), '+84901270001', 'completed', 4, true, 4));
select is(public.review_eligible((select id from bk where name = 'ok'), pg_temp.u(271001)) ->> 'eligible', 'true', 'đủ điều kiện: completed + confirmed_at + trong cửa sổ');
select is(public.review_eligible((select id from bk where name = 'public'), pg_temp.u(271001)) ->> 'reason', 'NOT_APP_BOOKING', 'booking public → NOT_APP_BOOKING (D12)');
select is(public.review_eligible((select id from bk where name = 'other'), pg_temp.u(271001)) ->> 'reason', 'NOT_APP_BOOKING', 'booking của khách khác → NOT_APP_BOOKING');
select is(public.review_eligible((select id from bk where name = 'notdone'), pg_temp.u(271001)) ->> 'reason', 'NOT_COMPLETED', 'confirmed chưa bấm "đã diễn ra" → NOT_COMPLETED');
select is(public.review_eligible((select id from bk where name = 'noconfirm'), pg_temp.u(271001)) ->> 'reason', 'NOT_CONFIRMED', 'chưa từng được thợ chốt (confirmed_at null) → NOT_CONFIRMED');
select is(public.review_eligible((select id from bk where name = 'window'), pg_temp.u(271001)) ->> 'reason', 'WINDOW_CLOSED', 'quá ends_at + 30 ngày và completed_at + 14 ngày → WINDOW_CLOSED');
select is(public.review_eligible((select id from bk where name = 'latedone'), pg_temp.u(271001)) ->> 'eligible', 'true', 'thợ chốt muộn (completed_at 5 ngày trước) vẫn còn 14 ngày');
select is(public.review_eligible((select id from bk where name = 'marked'), pg_temp.u(271001)) ->> 'eligible', 'true', 'khách bấm "đã diễn ra" (X15) → đủ điều kiện dù status = confirmed');
select is(public.review_eligible((select id from bk where name = 'self'), pg_temp.u(271003)) ->> 'reason', 'SELF_REVIEW', 'cùng SĐT với thợ → SELF_REVIEW');
select is(public.review_eligible((select id from bk where name = 'inactive'), pg_temp.u(271001)) ->> 'reason', 'ACCOUNT_INACTIVE', 'thợ suspended → ACCOUNT_INACTIVE');
select ok((select (public.review_eligible(b.id, pg_temp.u(271001)) ->> 'deadline')::timestamptz > now() + interval '20 days' from public.bookings b where b.id = (select id from bk where name = 'ok')),
  'deadline = ends_at + 30 ngày');
-- gói cọc 0%: không có payments(deposit), thợ duyệt (confirmed_at) → đánh giá được
select is((select count(*)::int from public.payments where booking_id = (select id from bk where name = 'ok')), 0, 'fixture: không có payments(deposit)');

-- ---------------------------------------------------------------- customer_get_review_context + submit
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271001));
select is(public.customer_get_review_context((select id from bk where name = 'ok')) ->> 'eligible', 'true', 'context: eligible');
select is(pg_temp.err(public.customer_get_review_context((select id from bk where name = 'other'))), 'NOT_FOUND', 'context: booking khách khác → NOT_FOUND');
select is(public.customer_get_review_context((select id from bk where name = 'public')) ->> 'ok', 'false', 'context: booking public (không customer_id) → NOT_FOUND');
select is(public.customer_get_review_context((select id from bk where name = 'window')) ->> 'reason', 'WINDOW_CLOSED', 'context: reason WINDOW_CLOSED');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'ok'), 0::smallint, 'x')), 'VALIDATION', 'rating 0 → VALIDATION');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'ok'), 6::smallint, 'x')), 'VALIDATION', 'rating 6 → VALIDATION');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'ok'), 5::smallint, repeat('a', 1001))), 'VALIDATION', 'body > 1000 → VALIDATION');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'ok'), 5::smallint, 'ok', 'gọi 0901234567')), 'VALIDATION', 'author_display có SĐT → VALIDATION');
select is(public.customer_submit_review((select id from bk where name = 'notdone'), 5::smallint, 'ok') -> 'codes' ->> 0, 'NOT_COMPLETED', 'NOT_ELIGIBLE kèm codes [NOT_COMPLETED]');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'window'), 5::smallint, 'ok')), 'WINDOW_CLOSED', 'hết cửa sổ → WINDOW_CLOSED');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'inactive'), 5::smallint, 'ok')), 'FORBIDDEN', 'thợ suspended → FORBIDDEN');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'other'), 5::smallint, 'ok')), 'NOT_FOUND', 'booking của khách khác → NOT_FOUND');
create temp table r1 as select public.customer_submit_review((select id from bk where name = 'ok'), 4::smallint, 'Chụp đẹp, đúng hẹn') r;
grant all on r1 to public;
select is((select r ->> 'status' from r1), 'published', 'đăng thành công, không tín hiệu rủi ro → published');
select ok((select (r ->> 'editableUntil')::timestamptz between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour' from r1), 'editableUntil = +7 ngày');
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'ok'), 4::smallint, 'lần hai')), 'ALREADY_EXISTS', 'đánh giá lần hai cho cùng booking → ALREADY_EXISTS');
select is(public.customer_get_review_context((select id from bk where name = 'ok')) #>> '{existing,rating}', '4', 'context: existing.rating');
select is(public.customer_get_review_context((select id from bk where name = 'ok')) #>> '{existing,editable}', 'true', 'context: editable');
select is(public.customer_get_review_context((select id from bk where name = 'ok')) ->> 'reason', 'ALREADY_REVIEWED', 'context: reason ALREADY_REVIEWED');
-- X24: đánh giá thứ hai cùng thợ trong 30 ngày
select is(public.customer_submit_review((select id from bk where name = 'latedone'), 5::smallint, 'lại') -> 'codes' ->> 0, 'RECENT_REVIEW',
  'đánh giá thứ hai cùng thợ trong 30 ngày → NOT_ELIGIBLE (RECENT_REVIEW)');
reset role;
select is((select author_display from public.reviews where id = (select (r ->> 'reviewId')::uuid from r1)), 'Trần B.', 'author_display mặc định "Họ + chữ cái đầu"');
select is(pg_temp.pp(pg_temp.u(270001)), '1:4', 'trigger điểm: rating_count/rating_sum');
select is((select count(*)::int from public.booking_events where booking_id = (select id from bk where name = 'ok') and event = 'review_posted' and actor = 'client'), 1, 'booking_events review_posted');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(270001) and kind = 'review_received' and payload = '{}'::jsonb), 1, 'outbox thợ review_received, payload không chứa PII');
select is((select (public.review_eligible((select id from bk where name = 'latedone'), pg_temp.u(271001)) ->> 'reason')), 'RECENT_REVIEW', 'review_eligible: RECENT_REVIEW');
set session_replication_role = replica;
update public.reviews set created_at = now() - interval '31 days' where id = (select (r ->> 'reviewId')::uuid from r1);
set session_replication_role = origin;
select is(public.review_eligible((select id from bk where name = 'latedone'), pg_temp.u(271001)) ->> 'eligible', 'true', 'sau 30 ngày đánh giá khác cùng thợ được phép');
set session_replication_role = replica;
update public.reviews set created_at = now() where id = (select (r ->> 'reviewId')::uuid from r1);
set session_replication_role = origin;

-- ---------------------------------------------------------------- held: nội dung có liên hệ / tài khoản mới / cùng thiết bị (BR-70, P28-52)
insert into bk values
  ('held',   pg_temp.bk(pg_temp.u(270002), pg_temp.u(271002), '+84901270002', 'completed', 2, true, 2)),
  ('newacc', pg_temp.bk(pg_temp.u(270002), pg_temp.u(271004), '+84901270004', 'completed', 4, true, 4)),
  ('dev1',   pg_temp.bk(pg_temp.u(270006), pg_temp.u(271005), '+84901270005', 'completed', 2, true, 2)),
  ('dev2',   pg_temp.bk(pg_temp.u(270006), pg_temp.u(271006), '+84901270006', 'completed', 4, true, 4));
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271002));
create temp table r2 as select public.customer_submit_review((select id from bk where name = 'held'), 1::smallint, 'liên hệ zalo 0912345678 nhé') r;
grant all on r2 to public;
select is((select r ->> 'status' from r2), 'held', 'nội dung có SĐT/Zalo → held');
select pg_temp.as_user(pg_temp.u(271004));
create temp table r3 as select public.customer_submit_review((select id from bk where name = 'newacc'), 5::smallint, 'tốt') r;
grant all on r3 to public;
select is((select r ->> 'status' from r3), 'held', 'tài khoản < 7 ngày → held');
select pg_temp.as_user(pg_temp.u(271005));
create temp table r4 as select public.customer_submit_review((select id from bk where name = 'dev1'), 5::smallint, 'tốt') r;
grant all on r4 to public;
select pg_temp.as_user(pg_temp.u(271006));
create temp table r5 as select public.customer_submit_review((select id from bk where name = 'dev2'), 5::smallint, 'tốt') r;
grant all on r5 to public;
select is((select r ->> 'status' from r4), 'published', 'khách đầu tiên cùng device_hash → published');
select is((select r ->> 'status' from r5), 'held', 'tài khoản thứ hai cùng device_hash đánh giá cùng thợ → held');
reset role;
select ok((select hold_reason_codes @> array['CONTACT_INFO'] from public.reviews where id = (select (r ->> 'reviewId')::uuid from r2)), 'hold_reason_codes: CONTACT_INFO');
select ok((select hold_reason_codes @> array['NEW_ACCOUNT'] from public.reviews where id = (select (r ->> 'reviewId')::uuid from r3)), 'hold_reason_codes: NEW_ACCOUNT');
select ok((select hold_reason_codes @> array['SAME_DEVICE'] from public.reviews where id = (select (r ->> 'reviewId')::uuid from r5)), 'hold_reason_codes: SAME_DEVICE');
select is(pg_temp.pp(pg_temp.u(270002)), '0:0', 'held không tính vào điểm');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(270002) and kind = 'review_received'), 0, 'held: thợ không nhận review_received');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(270002));
select is((select count(*)::int from public.reviews), 0, 'thợ không thấy đánh giá held (RLS)');
reset role;
-- vận hành mở (bước I có admin_restore_review): ở đây chỉ kiểm trigger điểm khi held → published
update public.reviews set status = 'published' where id = (select (r ->> 'reviewId')::uuid from r2);
select is(pg_temp.pp(pg_temp.u(270002)), '1:1', 'held → published: bắt đầu tính điểm');

-- ---------------------------------------------------------------- sửa đánh giá (D6, P28-21)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271001));
select is(public.customer_update_review((select (r ->> 'reviewId')::uuid from r1), 5::smallint, 'Rất tốt') ->> 'status', 'published', 'sửa trong hạn');
reset role;
select is(pg_temp.pp(pg_temp.u(270001)), '1:5', 'trigger điểm cập nhật khi sửa rating');
select is((select count(*)::int from public.review_edits where review_id = (select (r ->> 'reviewId')::uuid from r1) and rating = 4 and body = 'Chụp đẹp, đúng hẹn'), 1, 'bản cũ vào review_edits');
select ok((select edited_at is not null from public.reviews where id = (select (r ->> 'reviewId')::uuid from r1)), 'edited_at được đặt');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271002));
select is(pg_temp.err(public.customer_update_review((select (r ->> 'reviewId')::uuid from r1), 1::smallint, 'phá')), 'NOT_FOUND', 'khách khác không sửa đánh giá người khác');
select pg_temp.as_user(pg_temp.u(271001));
select is(public.customer_update_review((select (r ->> 'reviewId')::uuid from r1), 5::smallint, 'liên hệ 0987654321') ->> 'status', 'held', 'bản sửa có SĐT → held lại');
reset role;
select is(pg_temp.pp(pg_temp.u(270001)), '0:0', 'sửa thành held: gỡ khỏi điểm');
update public.reviews set status = 'published', hold_reason_codes = '{}' where id = (select (r ->> 'reviewId')::uuid from r1);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271001));
select throws_ok($$delete from public.reviews$$, '42501', null, 'khách không xoá đánh giá (không RLS delete)');
select throws_ok($$update public.reviews set rating = 1$$, '42501', null, 'khách không update trực tiếp reviews');
select throws_ok($$select customer_id from public.reviews$$, '42501', null, 'không đọc cột customer_id');
select throws_ok($$select hold_reason_codes from public.reviews$$, '42501', null, 'không đọc cột hold_reason_codes');
select throws_ok($$select counts_in_score from public.reviews$$, '42501', null, 'không đọc cột counts_in_score');
select throws_ok($$select edit_deadline from public.reviews$$, '42501', null, 'không đọc cột edit_deadline');

-- ---------------------------------------------------------------- trả lời của thợ (BR-69)
select pg_temp.as_user(pg_temp.u(270002));
select is(pg_temp.err(public.owner_reply_review((select (r ->> 'reviewId')::uuid from r1), 'Cảm ơn')), 'NOT_FOUND', 'thợ khác không trả lời đánh giá của thợ A');
select is(pg_temp.err(public.owner_reply_review((select (r ->> 'reviewId')::uuid from r3), 'Cảm ơn')), 'NOT_FOUND', 'đánh giá held → NOT_FOUND');
select pg_temp.as_user(pg_temp.u(270001));
select is(public.owner_reply_review((select (r ->> 'reviewId')::uuid from r1), 'gọi lại 0901234567 nhé') -> 'detail', '"CONTENT_REJECTED"'::jsonb, 'trả lời có SĐT → VALIDATION (CONTENT_REJECTED)');
select is(public.owner_reply_review((select (r ->> 'reviewId')::uuid from r1), 'Cảm ơn anh/chị đã tin tưởng') ->> 'ok', 'true', 'thợ trả lời');
select is(pg_temp.err(public.owner_reply_review((select (r ->> 'reviewId')::uuid from r1), 'trả lời nữa')), 'ALREADY_EXISTS', 'trả lời lần hai → ALREADY_EXISTS');
select is((select owner_reply from public.reviews where id = (select (r ->> 'reviewId')::uuid from r1)), 'Cảm ơn anh/chị đã tin tưởng', 'thợ đọc được trả lời của mình');
select throws_ok($$update public.reviews set owner_reply = 'sửa'$$, '42501', null, 'thợ không update trực tiếp trả lời');
select pg_temp.as_user(pg_temp.u(271001));
select is(pg_temp.err(public.customer_update_review((select (r ->> 'reviewId')::uuid from r1), 3::smallint, 'đổi ý')), 'WINDOW_CLOSED', 'sau khi thợ trả lời → WINDOW_CLOSED (D6)');
reset role;
select throws_ok(format($$update public.reviews set owner_reply = 'đổi' where id = %L$$, (select (r ->> 'reviewId')::uuid from r1)), '42501', null, 'trigger: không sửa trả lời đã có (ngay cả superuser)');
select is((select count(*)::int from public.notifications_outbox where user_id = pg_temp.u(271001) and kind = 'review_replied' and audience = 'customer'), 1, 'outbox khách review_replied (audience customer)');
select is((select payload from public.notifications_outbox where kind = 'review_replied' limit 1), '{}'::jsonb, 'review_replied không có PII');
-- hết hạn sửa (7 ngày): tạo qua session_replication_role để bỏ trigger bảo vệ khi dựng dữ liệu
set session_replication_role = replica;
update public.reviews set edit_deadline = now() - interval '1 minute' where id = (select (r ->> 'reviewId')::uuid from r4);
set session_replication_role = origin;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271005));
select is(pg_temp.err(public.customer_update_review((select (r ->> 'reviewId')::uuid from r4), 1::smallint, 'muộn')), 'WINDOW_CLOSED', 'quá 7 ngày → WINDOW_CLOSED');
reset role;

-- ---------------------------------------------------------------- trigger điểm: ẩn / counts_in_score / khôi phục (P28-21)
update public.reviews set status = 'hidden', hidden_reason_code = 'SPAM' where id = (select (r ->> 'reviewId')::uuid from r4);
select is(pg_temp.pp(pg_temp.u(270006)), '0:0', 'hidden: gỡ khỏi điểm');
update public.reviews set status = 'published' where id = (select (r ->> 'reviewId')::uuid from r4);
select is(pg_temp.pp(pg_temp.u(270006)), '1:5', 'khôi phục: tính lại');
update public.reviews set counts_in_score = false where id = (select (r ->> 'reviewId')::uuid from r4);
select is(pg_temp.pp(pg_temp.u(270006)), '0:0', 'counts_in_score = false: không tính điểm');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271005));
select is(pg_temp.err(public.customer_update_review((select (r ->> 'reviewId')::uuid from r4), 1::smallint, 'x')), 'WINDOW_CLOSED', 'đánh giá đã hết hạn sửa/bị ẩn → WINDOW_CLOSED');
reset role;
update public.photographer_public set rating_count = 99, rating_sum = 1 where owner_id = pg_temp.u(270006);
select ok(public.system_recompute_ratings() >= 1, 'system_recompute_ratings sửa dữ liệu lệch');
select is(pg_temp.pp(pg_temp.u(270006)), '0:0', 'rating_* khớp lại sau đối chiếu');
select is(public.system_recompute_ratings(), 0, 'system_recompute_ratings idempotent');

-- ---------------------------------------------------------------- public_get_reviews (P28-22): avg chỉ khi count >= 3, distribution khi >= 5
insert into bk
  select 'g' || n, pg_temp.bk(pg_temp.u(270007), null, '+8490127' || lpad(n::text, 4, '0'), 'completed', 3 + n, true, 3 + n, false, 'public')
    from generate_series(1, 5) n;
select pg_temp.rv(pg_temp.u(270007), (select id from bk where name = 'g1'), 5);
select pg_temp.rv(pg_temp.u(270007), (select id from bk where name = 'g2'), 4);
set local role service_role;
select is(public.public_get_reviews('photographer-t27g') -> 'summary' ->> 'count', '2', 'summary.count = 2');
select is(public.public_get_reviews('photographer-t27g') -> 'summary' -> 'avg', null, 'count < 3: không trả avg (BR-67)');
reset role;
select pg_temp.rv(pg_temp.u(270007), (select id from bk where name = 'g3'), 3);
set local role service_role;
select is(public.public_get_reviews('photographer-t27g') -> 'summary' ->> 'avg', '4.0', 'count = 3: trả avg');
select is(public.public_get_reviews('photographer-t27g') -> 'summary' -> 'distribution', null, 'count < 5: không trả distribution');
reset role;
select pg_temp.rv(pg_temp.u(270007), (select id from bk where name = 'g4'), 5);
select pg_temp.rv(pg_temp.u(270007), (select id from bk where name = 'g5'), 5, 'held');
select pg_temp.rv(pg_temp.u(270007), gen_random_uuid(), 5, 'hidden') where false;
set local role service_role;
select is(public.public_get_reviews('photographer-t27g') -> 'summary' ->> 'count', '4', 'held không tính vào count');
reset role;
update public.reviews set status = 'published' where booking_id = (select id from bk where name = 'g5');
set local role service_role;
select is(public.public_get_reviews('photographer-t27g') -> 'summary' #>> '{distribution,5}', '3', 'count >= 5: có distribution');
select is(jsonb_array_length(public.public_get_reviews('photographer-t27g') -> 'items'), 5, 'liệt kê 5 đánh giá published');
select ok(public.public_get_reviews('photographer-t27g') #>> '{items,0,shootMonth}' ~ '^\d{4}-\d{2}$', 'shootMonth dạng YYYY-MM');
select ok(not (public.public_get_reviews('photographer-t27g')::text ~* '(customer_id|owner_id|"phone"|hold_reason|counts_in_score)'), 'public_get_reviews không lộ customer_id/owner_id/SĐT');
select is(pg_temp.err(public.public_get_reviews('photographer-t27c')), 'NOT_FOUND', 'thợ suspended → NOT_FOUND');
select is(pg_temp.err(public.public_get_reviews('khong-co')), 'NOT_FOUND', 'slug lạ → NOT_FOUND');
select is(jsonb_array_length(public.public_get_reviews('photographer-t27g', 0, 2) -> 'items'), 2, 'phân trang limit 2');
select is((public.public_get_reviews('photographer-t27g', 0, 2) ->> 'nextCursor')::int, 2, 'nextCursor = 2');
reset role;

-- ---------------------------------------------------------------- customer_mark_shoot_happened (X15, P28-55)
insert into bk values
  ('m_ok',   pg_temp.bk(pg_temp.u(270004), pg_temp.u(271001), '+84901270001', 'confirmed', 8, true)),
  ('m_soon', pg_temp.bk(pg_temp.u(270004), pg_temp.u(271001), '+84901270001', 'confirmed', 3, true)),
  ('m_late', pg_temp.bk(pg_temp.u(270004), pg_temp.u(271001), '+84901270001', 'confirmed', 40, true)),
  ('m_pend', pg_temp.bk(pg_temp.u(270004), pg_temp.u(271001), '+84901270001', 'completed', 12, true, 12));
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271001));
select is(pg_temp.err(public.customer_mark_shoot_happened((select id from bk where name = 'm_soon'))), 'TOO_SOON', '< 7 ngày sau ends_at → TOO_SOON');
select ok((public.customer_mark_shoot_happened((select id from bk where name = 'm_soon')) ->> 'retryAfterSec')::int > 0, 'TOO_SOON kèm retryAfterSec');
select is(pg_temp.err(public.customer_mark_shoot_happened((select id from bk where name = 'm_late'))), 'WINDOW_CLOSED', '> 30 ngày → WINDOW_CLOSED');
select is(pg_temp.err(public.customer_mark_shoot_happened((select id from bk where name = 'm_pend'))), 'INVALID_TRANSITION', 'không phải confirmed → INVALID_TRANSITION');
select is(pg_temp.err(public.customer_mark_shoot_happened((select id from bk where name = 'other'))), 'NOT_FOUND', 'lịch khách khác → NOT_FOUND');
select is(public.customer_mark_shoot_happened((select id from bk where name = 'm_ok')) ->> 'ok', 'true', 'đủ 7 ngày → ok');
select ok((public.customer_mark_shoot_happened((select id from bk where name = 'm_ok')) ->> 'reviewDeadline')::timestamptz > now() + interval '10 days', 'reviewDeadline trả về');
reset role;
select is((select status from public.bookings where id = (select id from bk where name = 'm_ok')), 'confirmed', 'status không đổi (không push cho thợ)');
select is((select count(*)::int from public.booking_events where booking_id = (select id from bk where name = 'm_ok') and event = 'shoot_marked'), 1, 'booking_events shoot_marked ghi một lần (idempotent)');
select is(public.review_eligible((select id from bk where name = 'm_ok'), pg_temp.u(271001)) ->> 'eligible', 'true', 'sau khi bấm: eligible (điều kiện 3)');

-- ---------------------------------------------------------------- customer_list_bookings / customer_get_booking (TODO(F) của P4)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271001));
select is((select i ->> 'canReview' from jsonb_array_elements(public.customer_list_bookings('past', null, 20) -> 'items') i
            where i ->> 'bookingId' = (select id::text from bk where name = 'm_ok')), 'true', 'list: canReview = true');
select is((select i ->> 'reviewed' from jsonb_array_elements(public.customer_list_bookings('past', null, 20) -> 'items') i
            where i ->> 'bookingId' = (select id::text from bk where name = 'ok')), 'true', 'list: reviewed = true');
select is((select i ->> 'canReview' from jsonb_array_elements(public.customer_list_bookings('past', null, 20) -> 'items') i
            where i ->> 'bookingId' = (select id::text from bk where name = 'ok')), 'false', 'list: đã đánh giá → canReview = false');
select is((select i ->> 'canReview' from jsonb_array_elements(public.customer_list_bookings('past', null, 20) -> 'items') i
            where i ->> 'bookingId' = (select id::text from bk where name = 'window')), 'false', 'list: hết hạn → canReview = false');
select is(public.customer_get_booking((select id from bk where name = 'ok')) #>> '{booking,review,rating}', '5', 'detail: review.rating');
select is(public.customer_get_booking((select id from bk where name = 'ok')) #>> '{booking,review,status}', 'published', 'detail: review.status');
select is(public.customer_get_booking((select id from bk where name = 'ok')) #>> '{booking,review,ownerReply}', 'Cảm ơn anh/chị đã tin tưởng', 'detail: review.ownerReply');
select ok(public.customer_get_booking((select id from bk where name = 'ok')) #>> '{booking,review,editableUntil}' is not null, 'detail: review.editableUntil');
select ok(public.customer_get_booking((select id from bk where name = 'm_ok')) #> '{booking,review}' is null, 'detail: chưa đánh giá → không có khoá review');
reset role;

-- ---------------------------------------------------------------- nhắc đánh giá (BR-66, §7.1)
insert into bk values
  ('p1', pg_temp.bk(pg_temp.u(270005), pg_temp.u(271002), '+84901270002', 'completed', 2, true, 2)),
  ('p2', pg_temp.bk(pg_temp.u(270005), pg_temp.u(271002), '+84901270002', 'completed', 10, true, 10)),
  ('p3', pg_temp.bk(pg_temp.u(270005), pg_temp.u(271002), '+84901270002', 'completed', 45, true, 45)),
  ('p4', pg_temp.bk(pg_temp.u(270005), pg_temp.u(271002), '+84901270002', 'completed', 0, true, 0));
select ok(public.system_enqueue_review_prompts() >= 2, 'system_enqueue_review_prompts tạo tin');
select is((select count(*)::int from public.notifications_outbox where dedupe_key = 'review_prompt:' || (select id from bk where name = 'p1') || ':1' and audience = 'customer'), 1, 'lần 1: 10:00 VN ngày kế tiếp (đã qua)');
select is((select count(*)::int from public.notifications_outbox where dedupe_key = 'review_prompt:' || (select id from bk where name = 'p2') || ':2'), 1, 'lần 2: sau 7 ngày kể từ lần 1');
select is((select count(*)::int from public.notifications_outbox where dedupe_key like 'review_prompt:' || (select id from bk where name = 'p3') || '%'), 0, 'quá 30 ngày: không nhắc');
select is((select count(*)::int from public.notifications_outbox where dedupe_key like 'review_prompt:' || (select id from bk where name = 'p4') || '%'), 0, 'vừa hoàn thành hôm nay: chưa nhắc');
select is((select count(*)::int from public.notifications_outbox where dedupe_key like 'review_prompt:' || (select id from bk where name = 'ok') || '%'), 0, 'đã đánh giá: không nhắc');
select is(public.system_enqueue_review_prompts(), 0, 'idempotent (dedupe_key)');
select ok(not exists (select 1 from public.notifications_outbox where kind = 'review_prompt' and payload::text ~* '(phone|location|note)'), 'payload review_prompt không có PII');

-- ---------------------------------------------------------------- quét rủi ro hồi tố (BR-70)
insert into auth.users (id, email, aud, role) select pg_temp.u(273000 + n), 'k' || n || '@t27.local', 'authenticated', 'authenticated' from generate_series(1, 10) n;
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at, created_at)
  select pg_temp.u(273000 + n), 'K' || n, '+8490127' || lpad((5000 + n)::text, 4, '0'), 'v1', now(), now() - interval '2 days' from generate_series(1, 10) n;
insert into bk
  select 'k' || n, pg_temp.bk(pg_temp.u(270001), pg_temp.u(273000 + n), '+8490127' || lpad((5000 + n)::text, 4, '0'), 'completed', 20 + n, true, 20 + n)
    from generate_series(1, 10) n;
insert into public.reviews (booking_id, owner_id, customer_id, rating, body, author_display, status, edit_deadline)
  select (select id from bk where name = 'k' || n), pg_temp.u(270001), pg_temp.u(273000 + n), 5, 'Tốt', 'K.', 'published', now() + interval '7 days'
    from generate_series(1, 10) n;
select is(public.system_scan_review_risk(), 11, 'held hồi tố: 10 đánh giá cụm (TK < 7 ngày, 1 giờ) + 1 đánh giá cùng device_hash');
select is((select count(*)::int from public.reviews where owner_id = pg_temp.u(270001) and status = 'held' and 'CLUSTER' = any (hold_reason_codes)), 10, 'hold_reason_codes: CLUSTER');
select is((select count(*)::int from public.audit_log where actor = 'system' and action = 'review_held_cluster'), 1, 'audit_log (actor=system) review_held_cluster');
select is((select count(*)::int from public.audit_log where actor = 'system' and action = 'review_held_same_device'), 1, 'audit_log (actor=system) review_held_same_device');
select is(pg_temp.pp(pg_temp.u(270001)), '1:5', 'điểm được tính lại: chỉ còn đánh giá hợp lệ');
select is(public.system_scan_review_risk(), 0, 'quét lại idempotent');

-- ---------------------------------------------------------------- owner_report kiểu review (P28-34)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(270001));
select is(pg_temp.err(public.owner_report('review', (select (r ->> 'reviewId')::uuid from r1), 'low_rating', null)), 'VALIDATION', 'không có lý do "điểm thấp" → VALIDATION');
select is(public.owner_report('review', (select (r ->> 'reviewId')::uuid from r1), 'low_rating', null) ->> 'detail', 'REASON_INVALID', 'detail REASON_INVALID');
select is(pg_temp.err(public.owner_report('customer', pg_temp.u(1), 'harassment', null)), 'NOT_FOUND', 'kiểu customer (bước I): booking không tồn tại → NOT_FOUND');
select is(pg_temp.err(public.owner_report('review', (select (r ->> 'reviewId')::uuid from r3), 'spam', null)), 'NOT_FOUND', 'đánh giá held → NOT_FOUND (thợ không thấy)');
select pg_temp.as_user(pg_temp.u(270002));
select is(pg_temp.err(public.owner_report('review', (select (r ->> 'reviewId')::uuid from r1), 'spam', null)), 'NOT_FOUND', 'thợ khác không báo cáo đánh giá của thợ A');
select pg_temp.as_user(pg_temp.u(270001));
select is(public.owner_report('review', (select (r ->> 'reviewId')::uuid from r1), 'fake_review', 'không phải khách của tôi') ->> 'ok', 'true', 'báo cáo đánh giá');
select is(pg_temp.err(public.owner_report('review', (select (r ->> 'reviewId')::uuid from r1), 'spam', null)), 'ALREADY_EXISTS', 'báo cáo trùng khi chưa xử lý → ALREADY_EXISTS');
select throws_ok($$select * from public.abuse_reports$$, '42501', null, 'thợ không đọc được abuse_reports');
select pg_temp.as_user(pg_temp.u(271001));
select throws_ok($$select * from public.abuse_reports$$, '42501', null, 'khách không đọc được abuse_reports');
reset role;
select is((select snapshot ->> 'reviewId' from public.abuse_reports where target_type = 'review'), (select r ->> 'reviewId' from r1), 'snapshot chứa reviewId');
select is((select reporter_role || ':' || severity from public.abuse_reports where target_type = 'review'), 'owner:s3', 'reporter_role = owner, severity suy từ lý do');

-- ---------------------------------------------------------------- rate limit (BR-70)
insert into public.rate_limits (key, window_start, count) values ('rev:' || pg_temp.u(271002)::text, now(), 10)
  on conflict (key) do update set window_start = now(), count = 10;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(271002));
select is(pg_temp.err(public.customer_submit_review((select id from bk where name = 'other'), 5::smallint, 'ok')), 'RATE_LIMITED', 'quá 10 đánh giá/ngày → RATE_LIMITED');
reset role;

select * from finish();
rollback;
