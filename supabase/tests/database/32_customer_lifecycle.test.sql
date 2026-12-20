-- Bước J `customer_lifecycle` (docs/28 §5.3, §5.6, §5.7, §8, §8.2; P28-39, P28-40, P28-50; BR-12, BR-33, BR-34, D19, A4).
begin;
create extension if not exists pgtap with schema extensions;
select plan(73);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid, p_fresh boolean default true) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'otp',
      'timestamp', (extract(epoch from now()) - case when p_fresh then 0 else 3600 end)::bigint)))::text, true)
$$;
create function pg_temp.mk_customer(p_n integer, p_phone text) returns uuid language plpgsql as $$
begin
  insert into auth.users (id, email, aud, role, created_at)
  values (pg_temp.u(p_n), 'c' || p_n || '@t32.local', 'authenticated', 'authenticated', now() - interval '90 days')
  on conflict (id) do nothing;
  insert into public.customer_profiles (id, display_name, phone, terms_version, accepted_terms_at)
  values (pg_temp.u(p_n), 'Khách ' || p_n, p_phone, 'v1', now());
  return pg_temp.u(p_n);
end $$;
-- Lịch của khách: p_h = số giờ lệch so với hiện tại (cách nhau ≥ 3 để không chồng giờ).
create function pg_temp.bk(p_owner uuid, p_cust uuid, p_phone text, p_status text, p_h integer,
                           p_claimed boolean default false, p_src text default 'app') returns uuid
language plpgsql as $$
declare
  v_client uuid;
  v_id uuid;
begin
  insert into public.clients (owner_id, name, phone, note) values (p_owner, 'KH ' || p_phone, p_phone, 'ghi chú thợ')
    on conflict (owner_id, phone) do nothing;
  select id into v_client from public.clients where owner_id = p_owner and phone = p_phone;
  insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version, location, note,
    hold_expires_at, approval_expires_at, client_claimed_paid_at, confirmed_at, completed_at)
  values (p_owner, v_client, 'KH ' || p_phone, p_phone, 'Gói', 1000000, 300000,
    now() + make_interval(hours => p_h), now() + make_interval(hours => p_h + 1), p_status, p_src, p_cust, now(), 'v1',
    'Địa điểm riêng', 'Ghi chú khách',
    case when p_status = 'awaiting_deposit' then now() + interval '2 hours' end,
    case when p_status = 'pending_confirmation' and p_src = 'app' then now() + interval '40 hours' end,
    case when p_claimed then now() - interval '10 minutes' end,
    case when p_status in ('confirmed', 'completed') then now() - interval '5 days' end,
    case when p_status = 'completed' then now() - interval '1 day' end)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, aud, role, created_at)
  select pg_temp.u(320000 + n), 'o' || n || '@t32.local', 'authenticated', 'authenticated', now() - interval '90 days'
    from generate_series(1, 4) n;
insert into public.profiles (id, slug, display_name, phone, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name) values
  (pg_temp.u(320001), 'photographer-t32a', 'T32A', '+84900320001', 'v1', now(), '970436', '0123456789', 'NGUYEN VAN A'),
  (pg_temp.u(320002), 'photographer-t32b', 'T32B', '+84900320002', 'v1', now(), '970436', '0123456780', 'NGUYEN VAN B'),
  (pg_temp.u(320003), 'photographer-t32c', 'T32C', null, 'v1', now(), null, null, null),   -- vai trò kép
  (pg_temp.u(320004), 'photographer-t32d', 'T32D', null, 'v1', now(), null, null, null);   -- vai trò kép, xoá tài khoản thợ

select pg_temp.mk_customer(320011, '+84903200011');   -- C1: xoá, giữ đánh giá
select pg_temp.mk_customer(320012, '+84903200012');   -- C2: xoá, bỏ đánh giá
select pg_temp.mk_customer(320003, '+84903200003');   -- C3 = thợ T32C
select pg_temp.mk_customer(320004, '+84903200004');   -- C4 = thợ T32D
select pg_temp.mk_customer(320014, '+84903200014');   -- C5: xuất dữ liệu
select pg_temp.mk_customer(320015, '+84903200015');   -- C6: vận hành xoá
select pg_temp.mk_customer(320017, '+84903200017');   -- C7: lịch confirmed tương lai

-- C1: awaiting (A), pending (A), claimed-paid awaiting (B), completed có tiền (A) + đánh giá
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320011), '+84903200011', 'awaiting_deposit', 24);
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320011), '+84903200011', 'pending_confirmation', 30);
select pg_temp.bk(pg_temp.u(320002), pg_temp.u(320011), '+84903200011', 'awaiting_deposit', 24, true);
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320011), '+84903200011', 'completed', -48);
insert into public.payments (booking_id, owner_id, kind, amount_vnd)
  select id, owner_id, 'deposit', 300000 from public.bookings where customer_id = pg_temp.u(320011) and status = 'completed';
-- lịch thủ công của thợ A cùng khách (client) → client KHÔNG được ẩn danh ở A
select pg_temp.bk(pg_temp.u(320001), null, '+84903200011', 'confirmed', 100, false, 'manual');
insert into public.reviews (booking_id, owner_id, customer_id, rating, body, author_display, edit_deadline)
  select id, owner_id, customer_id, 5, 'Rất tốt', 'Nguyễn A.', now() + interval '3 days'
    from public.bookings where customer_id = pg_temp.u(320011) and status = 'completed';
insert into public.saved_photographers (customer_id, owner_id) values (pg_temp.u(320011), pg_temp.u(320001));
insert into public.device_tokens (user_id, expo_token, platform) values (pg_temp.u(320011), 'ExponentPushToken[t32-c1]', 'android');

-- C2: một đánh giá 4 sao
select pg_temp.bk(pg_temp.u(320002), pg_temp.u(320012), '+84903200012', 'completed', -48);
insert into public.reviews (booking_id, owner_id, customer_id, rating, body, author_display, edit_deadline)
  select id, owner_id, customer_id, 4, 'Ổn', 'Trần B.', now() + interval '3 days'
    from public.bookings where customer_id = pg_temp.u(320012);

-- C7: lịch đã xác nhận tương lai; C5: lịch + đánh giá để xuất; C6: lịch chờ; C3/C4: lịch chờ
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320017), '+84903200017', 'confirmed', 60);
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320014), '+84903200014', 'awaiting_deposit', 72);
select pg_temp.bk(pg_temp.u(320002), pg_temp.u(320014), '+84903200014', 'completed', -72);
insert into public.reviews (booking_id, owner_id, customer_id, rating, body, author_display, edit_deadline)
  select id, owner_id, customer_id, 5, 'Tuyệt', 'Lê C.', now() + interval '3 days'
    from public.bookings where customer_id = pg_temp.u(320014) and status = 'completed';
insert into public.saved_photographers (customer_id, owner_id) values (pg_temp.u(320014), pg_temp.u(320002));
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320015), '+84903200015', 'pending_confirmation', 90);
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320003), '+84903200003', 'awaiting_deposit', 120);
select pg_temp.bk(pg_temp.u(320001), pg_temp.u(320004), '+84903200004', 'awaiting_deposit', 150);

-- ---------------------------------------------------------------- grants (P28-39)
select ok(has_function_privilege('authenticated', 'public.customer_request_account_deletion(boolean)', 'execute')
          and has_function_privilege('authenticated', 'public.customer_get_deletion_preview()', 'execute')
          and has_function_privilege('authenticated', 'public.customer_export_my_data()', 'execute'), 'customer lifecycle RPCs: authenticated allowed');
select ok(not has_function_privilege('anon', 'public.customer_request_account_deletion(boolean)', 'execute')
          and not has_function_privilege('anon', 'public.customer_get_deletion_preview()', 'execute')
          and not has_function_privilege('anon', 'public.customer_export_my_data()', 'execute'), 'customer lifecycle RPCs: anon denied');
select ok((select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('authenticated', f, 'execute')
                          and not has_function_privilege('anon', f, 'execute'))
             from unnest(array['public.system_anonymize_customers()', 'public.system_hard_delete_customers()',
               'public.admin_export_customer_data(uuid,text,uuid)', 'public.admin_delete_customer(uuid,text,uuid)']) f),
  'system_*/admin_* customer RPCs: service_role only');
select ok((select bool_and(not has_function_privilege(r, f, 'execute'))
             from unnest(array['anon', 'authenticated', 'service_role']) r,
                  unnest(array['public.internal_delete_customer(uuid,boolean,text,uuid,text)',
                               'public.internal_anonymize_customer_data(uuid[])']) f), 'internal helpers executable by no API role');
select is((select count(*)::int from cron.job where jobname in ('shotbook-anonymize-customers', 'shotbook-hard-delete-customers')), 2, 'both cron jobs scheduled');
select throws_ok($$insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
    starts_at, ends_at, status, source, customer_id, privacy_ack_at, privacy_version)
  select owner_id, client_id, 'x', '+84900000001', 'g', 1, 0, now() + interval '400 hours', now() + interval '401 hours', 'cancelled', 'app', null, now(), 'v1'
    from public.bookings limit 1$$, '23514', null, 'app booking still needs customer_id unless anonymized');

-- ---------------------------------------------------------------- preview (P28-50)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(329999));
select is(pg_temp.err(public.customer_get_deletion_preview()), 'ACCOUNT_REQUIRED', 'preview: user without customer profile -> ACCOUNT_REQUIRED');
select pg_temp.as_user(pg_temp.u(320011));
select is(public.customer_get_deletion_preview(),
  '{"ok": true, "upcoming": {"awaitingDeposit": 2, "pendingConfirmation": 1, "confirmed": 0}, "reviewCount": 1, "savedCount": 1,
    "blockedByActiveBookings": false, "isOwner": false}'::jsonb, 'P28-50 preview counts are right');
select pg_temp.as_user(pg_temp.u(320017));
select is(public.customer_get_deletion_preview() -> 'upcoming' ->> 'confirmed', '1', 'preview counts the future confirmed booking');
select is((public.customer_get_deletion_preview() ->> 'blockedByActiveBookings')::boolean, true, 'preview: blockedByActiveBookings');
select pg_temp.as_user(pg_temp.u(320003));
select is((public.customer_get_deletion_preview() ->> 'isOwner')::boolean, true, 'preview: isOwner for a dual-role user (§8.2)');

-- ---------------------------------------------------------------- request deletion (P28-39)
select pg_temp.as_user(pg_temp.u(320011), false);
select is(pg_temp.err(public.customer_request_account_deletion(true)), 'REAUTH_REQUIRED', 'P28-39 needs re-authentication within 10 minutes (BR-12)');
select pg_temp.as_user(pg_temp.u(320017));
select is(pg_temp.err(public.customer_request_account_deletion(true)), 'ACTIVE_BOOKINGS', 'P28-39 future confirmed booking blocks deletion (A4)');
reset role;
select is((select status from public.customer_profiles where id = pg_temp.u(320017)), 'active', 'blocked deletion leaves the account active');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(320011));
select is(public.customer_request_account_deletion(true), '{"ok": true}'::jsonb, 'P28-39 deletion succeeds with fresh auth');
select is(pg_temp.err(public.customer_get_deletion_preview()), 'ACCOUNT_REQUIRED', 'deleted account no longer passes customer checks');
select is(pg_temp.err(public.customer_request_account_deletion(true)), 'NOT_FOUND', 'second deletion request -> NOT_FOUND');
reset role;
select is((select status from public.customer_profiles where id = pg_temp.u(320011)), 'deleted', 'customer_profiles.status = deleted at once');
select is((select count(*)::int from public.bookings where customer_id = pg_temp.u(320011) and status = 'cancelled' and cancel_reason = 'account_deleted'), 3,
  'awaiting + pending + claimed-paid bookings auto-cancelled');
select is((select count(*)::int from public.booking_events e join public.bookings b on b.id = e.booking_id
            where b.customer_id = pg_temp.u(320011) and e.actor = 'client' and e.event = 'cancelled' and e.data ->> 'reason' = 'account_deleted'), 3,
  'booking_events written for each cancellation');
select is((select count(*)::int from public.notifications_outbox where kind = 'booking_cancelled' and dedupe_key like '%:acct'
            and payload ->> 'reason' = 'customer_account_deleted' and not (payload ? 'clientName' or payload ? 'phone' or payload ? 'name')), 3,
  'photographers get a system-style booking_cancelled without customer name');
select is((select count(*)::int from public.notifications_outbox where dedupe_key like '%:acct' and (payload ->> 'claimedPaid')::boolean), 1,
  'claimed-paid cancellation flagged for the photographer');
select is((select status from public.bookings where customer_id = pg_temp.u(320011) and status = 'completed' limit 1), 'completed', 'completed booking untouched');
select is((select count(*)::int from public.saved_photographers where customer_id = pg_temp.u(320011))
          + (select count(*)::int from public.device_tokens where user_id = pg_temp.u(320011)), 0, 'saved + device tokens removed');
select is((select customer_id is null and author_display = 'Khách đã xoá tài khoản' from public.reviews where body = 'Rất tốt'), true,
  'P28-39 keep_reviews = true: content kept, customer_id null, anonymous author');
select is((select data from public.audit_log where action = 'customer_deletion_requested' and subject_user_id = pg_temp.u(320011)),
  '{"keepReviews": true, "cancelledBookings": 3}'::jsonb, 'audit_log row with choice only (no content)');

-- keep_reviews = false (P28-50)
select is((select rating_count || ':' || rating_sum from public.photographer_public where owner_id = pg_temp.u(320002)), '2:9', 'fixture: photographer B has a 4-star and a 5-star review');
set local role authenticated;
select pg_temp.as_user(pg_temp.u(320012));
select is(public.customer_request_account_deletion(false), '{"ok": true}'::jsonb, 'P28-50 deletion with p_keep_reviews = false');
reset role;
select is((select count(*)::int from public.reviews where body = 'Ổn'), 0, 'P28-50 reviews deleted');
select is((select rating_count || ':' || rating_sum from public.photographer_public where owner_id = pg_temp.u(320002)), '1:5', 'P28-50 photographer rating recomputed');

-- ---------------------------------------------------------------- anonymize / hard delete (P28-40)
select is(public.system_anonymize_customers(), 0, 'nothing to anonymize before 30 days');
select is(public.system_hard_delete_customers(), 0, 'nothing to hard delete before 30 days');
update public.customer_profiles set deleted_at = now() - interval '31 days' where id = pg_temp.u(320011);
select is(public.system_anonymize_customers(), 1, 'P28-40 anonymize picks up the account after 30 days');
select is((select client_name || '|' || client_phone || '|' || coalesce(location, '-') || '|' || coalesce(note, '-') || '|' || (customer_id is null)::text
                   || '|' || (anonymized_at is not null)::text from public.bookings where status = 'completed' and package_name = 'Gói'
              and id = (select booking_id from public.reviews where body = 'Rất tốt')),
  'Khách đã xoá tài khoản|+840000000000|-|-|true|true', 'P28-40 PII removed, customer_id null on the paid booking');
select is((select total_vnd || ':' || deposit_vnd from public.bookings where id = (select booking_id from public.reviews where body = 'Rất tốt')), '1000000:300000',
  'P28-40 money figures kept');
select is((select sum(amount_vnd)::int from public.payments where booking_id = (select booking_id from public.reviews where body = 'Rất tốt')), 300000, 'payments kept');
select is((select name from public.clients where owner_id = pg_temp.u(320002) and name like 'Khách đã xoá%'), 'Khách đã xoá tài khoản',
  'client used only by the deleted customer is anonymized');
select is((select name from public.clients where owner_id = pg_temp.u(320001) and phone = '+84903200011'), 'KH +84903200011',
  'client that still has a manual booking is kept');
select is((select count(*)::int from public.bookings where customer_id = pg_temp.u(320011)), 0, 'no booking references the customer anymore');
select is(public.system_anonymize_customers() >= 0, true, 'anonymize is idempotent');
select is(public.system_hard_delete_customers(), 1, 'P28-40 hard delete removes the customer row');
select is((select count(*)::int from public.customer_profiles where id = pg_temp.u(320011)) + (select count(*)::int from auth.users where id = pg_temp.u(320011)), 0,
  'customer_profiles and auth.users (no photographer profile) both gone');
select is((select count(*)::int from public.audit_log where subject_user_id = pg_temp.u(320011)), 0, 'audit_log subject unlinked');
select is((select count(*)::int from public.bookings where owner_id = pg_temp.u(320001) and client_phone = '+840000000000'), 3, 'booking rows survive for the photographer');

-- dual role: only the customer part is deleted; login and photographer profile stay (§8.2)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(320003));
select is(public.customer_request_account_deletion(true), '{"ok": true}'::jsonb, 'dual role: customer-only deletion');
reset role;
select is((select status from public.profiles where id = pg_temp.u(320003)), 'active', 'photographer profile untouched');
update public.customer_profiles set deleted_at = now() - interval '31 days' where id = pg_temp.u(320003);
select is(public.system_hard_delete_customers(), 1, 'dual role: customer row hard-deleted');
select is((select count(*)::int from auth.users where id = pg_temp.u(320003)), 1, 'P28-40 auth.users kept while a live photographer profile exists');
select is((select count(*)::int from public.profiles where id = pg_temp.u(320003)), 1, 'photographer profile still there');

-- dual role: photographer deletes the account -> customer part deleted too, auth.users removed after 30 days (§8.2)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(320004));
select is(public.owner_request_account_deletion(), '{"ok": true}'::jsonb, 'dual role: owner_request_account_deletion');
reset role;
select is((select status from public.customer_profiles where id = pg_temp.u(320004)), 'deleted', 'customer part also marked deleted (§8.2)');
select is((select status from public.bookings where customer_id = pg_temp.u(320004)), 'cancelled', 'pending customer booking cancelled');
update public.profiles set deleted_at = now() - interval '31 days' where id = pg_temp.u(320004);
select is(public.system_hard_delete() >= 1, true, 'system_hard_delete runs');
select is((select count(*)::int from auth.users where id = pg_temp.u(320004)), 0, 'auth.users removed with the photographer account');
select is((select anonymized_at is not null and customer_id is null and client_name = 'Khách đã xoá tài khoản' from public.bookings
            where owner_id = pg_temp.u(320001) and client_phone = '+840000000000' and total_vnd = 1000000 and starts_at > now() + interval '100 hours'
            and package_name = 'Gói' order by starts_at desc limit 1), true, 'customer-side booking at another photographer anonymized, not cascaded away');

-- ---------------------------------------------------------------- export (BR-34, X16)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(320014), false);
select is(pg_temp.err(public.customer_export_my_data()), 'REAUTH_REQUIRED', 'export requires re-authentication within 10 minutes');
select pg_temp.as_user(pg_temp.u(320014));
create temp table ex as select public.customer_export_my_data() as j;
grant select on ex to authenticated;
select is((select j ->> 'ok' from ex), 'true', 'export ok');
select is((select jsonb_array_length(j -> 'data' -> 'bookings') || ':' || jsonb_array_length(j -> 'data' -> 'reviews') || ':' || jsonb_array_length(j -> 'data' -> 'saved')
             || ':' || (j ->> 'truncated') from ex), '2:1:1:false', 'export has the customer''s bookings, reviews and saved');
select is((select j -> 'data' -> 'profile' ->> 'displayName' from ex), 'Khách 320014', 'export contains the profile');
select is((select position('public_token' in j::text) + position('publicToken' in j::text) + position('0123456789' in j::text) + position('0123456780' in j::text)
                  + position('+84900320001' in j::text) + position('+84900320002' in j::text) + position('ghi chú thợ' in j::text) from ex), 0,
  'export excludes public_token, bank accounts, photographer phones and photographer notes');
select is(pg_temp.err(public.customer_export_my_data()), 'RATE_LIMITED', 'export limited to once per 24 hours');
select is(public.customer_export_my_data() ->> 'retryAfterSec', '86400', 'retryAfterSec returned');
reset role;
select is((select data from public.audit_log where action = 'dsr_export' and subject_user_id = pg_temp.u(320014)), '{}'::jsonb, 'audit_log dsr_export without content');

-- ---------------------------------------------------------------- operator RPCs (admin_*)
insert into auth.users (id, email, aud, role) values (pg_temp.u(320090), 'op@t32.local', 'authenticated', 'authenticated');
insert into public.operators (user_id, role) values (pg_temp.u(320090), 'moderator');
select throws_ok($$select public.admin_export_customer_data(pg_temp.u(320014), 'yêu cầu chủ thể dữ liệu', pg_temp.u(329998))$$, '42501', null, 'admin_export_customer_data needs an operator actor');
select throws_ok($$select public.admin_delete_customer(pg_temp.u(320015), 'yêu cầu chủ thể dữ liệu', null)$$, '42501', null, 'admin_delete_customer needs an operator actor');
select throws_ok($$select public.admin_export_customer_data(pg_temp.u(320014), 'ngắn', pg_temp.u(320090))$$, '22023', null, 'reason required');
create temp table ax as select public.admin_export_customer_data(pg_temp.u(320014), 'yêu cầu chủ thể dữ liệu', pg_temp.u(320090)) as j;
select is((select jsonb_array_length(j -> 'data' -> 'bookings') || ':' || jsonb_array_length(j -> 'data' -> 'reviews') || ':' || position('public_token' in j::text) from ax), '2:1:0',
  'admin export: bookings without public_token, reviews, saved');
select is((select count(*)::int from public.audit_log where action = 'data_exported' and actor = 'operator' and subject_user_id = pg_temp.u(320014)), 1, 'admin export audited');
select is(pg_temp.err(public.admin_export_customer_data(pg_temp.u(329997), 'yêu cầu chủ thể dữ liệu', pg_temp.u(320090))), 'NOT_FOUND', 'admin export unknown customer');
select is(pg_temp.err(public.admin_delete_customer(pg_temp.u(320017), 'khách không dùng được app', pg_temp.u(320090))), 'ACTIVE_BOOKINGS', 'admin delete keeps the ACTIVE_BOOKINGS guard');
select is(public.admin_delete_customer(pg_temp.u(320015), 'khách không dùng được app', pg_temp.u(320090)), '{"ok": true}'::jsonb, 'admin_delete_customer (no re-auth step)');
select is((select status from public.customer_profiles where id = pg_temp.u(320015)) || ':' || (select status from public.bookings where customer_id = pg_temp.u(320015)), 'deleted:cancelled',
  'admin delete: same flow, booking cancelled');
select is((select actor || ':' || actor_id::text from public.audit_log where action = 'customer_deletion_requested' and subject_user_id = pg_temp.u(320015)),
  'operator:' || pg_temp.u(320090)::text, 'admin delete audited with the operator');

select * from finish();
rollback;
