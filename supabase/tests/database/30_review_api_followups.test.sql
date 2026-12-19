-- P5 follow-ups (migration 20261219000031): review id, customer_get_reviews, canReview/canEdit, categoryNames.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;

insert into auth.users (id, email, aud, role, created_at) values
  (pg_temp.u(300001), 'o@t30.local', 'authenticated', 'authenticated', now() - interval '90 days'),
  (pg_temp.u(301001), 'c@t30.local', 'authenticated', 'authenticated', now() - interval '60 days');
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at) values
  (pg_temp.u(300001), 'photographer-t30', 'T30', '+84900300001', 'v1', now());
insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at) values
  (pg_temp.u(301001), 'Khách 30', '+84901300001', 'v1', now());
insert into public.clients (id, owner_id, name, phone) values
  (pg_temp.u(304001), pg_temp.u(300001), 'KH', '+84901300001');
insert into public.bookings (id, owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
                             starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, confirmed_at, completed_at) values
  (pg_temp.u(305001), pg_temp.u(300001), pg_temp.u(304001), 'KH', '+84901300001', 'Gói', 1000000, 300000,
   now() - interval '3 days 1 hour', now() - interval '3 days', 'completed', 'app', pg_temp.u(301001), now(), 'v1',
   now() - interval '4 days', now() - interval '3 days');
insert into public.photographer_categories (owner_id, category_id) values (pg_temp.u(300001), 1);
insert into public.saved_photographers (customer_id, owner_id) values (pg_temp.u(301001), pg_temp.u(300001));

-- grants
select ok(not has_function_privilege('anon', 'public.customer_get_reviews(text, integer, integer)', 'execute'), 'anon không gọi customer_get_reviews');
select ok(has_function_privilege('authenticated', 'public.customer_get_reviews(text, integer, integer)', 'execute'), 'authenticated gọi customer_get_reviews');
select ok(not has_function_privilege('authenticated', 'public.public_get_reviews(text, integer, integer)', 'execute'), 'public_get_reviews vẫn chỉ service_role');

set local role authenticated;
select pg_temp.as_user(pg_temp.u(301001));
-- canReview trước khi đánh giá
select is(public.customer_get_booking(pg_temp.u(305001)) #>> '{booking,canReview}', 'true', 'canReview = true khi đủ điều kiện');
select is(public.customer_get_booking(pg_temp.u(305001)) #> '{booking,review}', null, 'chưa có review');
select is(public.customer_list_saved(null, 20) #>> '{items,0,categoryNames,0}', 'Chân dung', 'list_saved: categoryNames tiếng Việt');
select is(public.customer_list_saved(null, 20) #>> '{items,0,categories,0}', 'chan-dung', 'list_saved: vẫn giữ slug');

select is(public.customer_submit_review(pg_temp.u(305001), 5::smallint, 'Rất tốt', null) ->> 'ok', 'true', 'khách gửi đánh giá');
select is(public.customer_get_booking(pg_temp.u(305001)) #>> '{booking,canReview}', 'false', 'canReview = false sau khi đã đánh giá');
select is(public.customer_get_booking(pg_temp.u(305001)) #>> '{booking,review,canEdit}', 'true', 'canEdit = true trong hạn, chưa có trả lời');

-- customer_get_reviews (đánh giá có thể ở trạng thái held do bộ lọc → ép published để kiểm đầu ra)
reset role;
update public.reviews set status = 'published' where booking_id = pg_temp.u(305001);
create temp table rid as select id::text as id from public.reviews where booking_id = pg_temp.u(305001);
grant select on rid to authenticated;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(301001));
select is(public.customer_get_reviews('photographer-t30') #>> '{items,0,rating}', '5', 'customer_get_reviews trả đánh giá published');
select ok((public.customer_get_reviews('photographer-t30') #>> '{items,0,id}') ~ '^[0-9a-f-]{36}$', 'mục có id (uuid)');
select is(public.customer_get_reviews('photographer-t30') #>> '{items,0,id}',
          (select id from rid), 'id trùng review thật');
select ok(not (public.customer_get_reviews('photographer-t30')::text ~* '(customer_id|owner_id|"phone")'), 'không lộ customer_id/owner_id/SĐT');
select is(public.customer_get_reviews('khong-co') ->> 'error', 'NOT_FOUND', 'slug lạ → NOT_FOUND');
select is(public.customer_get_reviews(repeat('a', 61)) ->> 'error', 'VALIDATION', 'slug quá dài → VALIDATION');

-- hết quyền sửa khi thợ trả lời / hidden
reset role;
update public.reviews set status = 'hidden', hidden_reason_code = 'SPAM' where booking_id = pg_temp.u(305001);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(301001));
select is(public.customer_get_booking(pg_temp.u(305001)) #>> '{booking,review,canEdit}', 'false', 'canEdit = false khi hidden');
reset role;
update public.reviews set status = 'published', hidden_reason_code = null where booking_id = pg_temp.u(305001);
set session_replication_role = replica;
update public.reviews set edit_deadline = now() - interval '1 minute' where booking_id = pg_temp.u(305001);
set session_replication_role = origin;
set local role authenticated;
select pg_temp.as_user(pg_temp.u(301001));
select is(public.customer_get_booking(pg_temp.u(305001)) #>> '{booking,review,canEdit}', 'false', 'canEdit = false khi quá hạn sửa');

-- không đăng nhập
select set_config('request.jwt.claims', '{}', true);
select is(public.customer_get_reviews('photographer-t30') ->> 'error', 'ACCOUNT_REQUIRED', 'không có uid → ACCOUNT_REQUIRED');

select * from finish();
rollback;
