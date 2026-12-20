-- Bước H `discovery` — điều kiện hiện, giờ trống tính sẵn, owner RPC (docs/28 §2.6.1, §4.4, §5.4; P28-27, P28-28, P28-31, P28-32, P28-56; BR-55, BR-56, X17).
begin;
create extension if not exists pgtap with schema extensions;
select plan(69);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
-- Thợ đủ điều kiện hiện: bìa + 7 ảnh mẫu đã duyệt, gói đủ "gồm gì", khu vực, thể loại, bank, đã xác minh, điều khoản mới.
create function pg_temp.mk_pro(p_n integer, p_slug text, p_name text, p_region smallint, p_cat smallint, p_price bigint, p_enabled boolean default true)
returns uuid language plpgsql as $$
declare
  v_id uuid := pg_temp.u(p_n);
  v_cover uuid;
begin
  insert into auth.users (id, email, aud, role, created_at) values (v_id, 'o' || p_n || '@t33.local', 'authenticated', 'authenticated', now() - interval '90 days');
  insert into public.profiles (id, slug, display_name, bio, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name)
  values (v_id, p_slug, p_name, 'Giới thiệu', '2026-12', now(), '970436', '0123456' || p_n, 'NGUYEN VAN A');
  insert into public.photographer_regions (owner_id, region_id, is_primary) values (v_id, p_region, true);
  insert into public.photographer_categories (owner_id, category_id) values (v_id, p_cat);
  insert into public.packages (owner_id, name, price_vnd, duration_min, deposit_percent, category_id, photo_count, location_count, delivery_days)
    values (v_id, 'Gói chính', p_price, 60, 30, p_cat, 20, 1, 7);
  insert into public.portfolio_media (owner_id, kind, category_id, status, width, height, blurhash)
    select v_id, 'sample', p_cat, 'approved', 1600, 1200, 'LEHV6nWB2yk8pyo0adR*.7kCMdnj' from generate_series(1, 8);
  select id into v_cover from public.portfolio_media where owner_id = v_id order by id limit 1;
  update public.photographer_public set cover_media_id = v_cover, verified_at = now(), discovery_enabled = p_enabled, tagline = 'Chụp đẹp' where owner_id = v_id;
  insert into public.availability_rules (owner_id, weekday, start_time, end_time) select v_id, d, '08:00', '18:00' from generate_series(0, 6) d;
  perform public.refresh_discovery_listing(v_id);
  return v_id;
end $$;
create function pg_temp.pp(p_owner uuid) returns public.photographer_public language sql as $$
  select * from public.photographer_public where owner_id = p_owner
$$;

-- ---------------------------------------------------------------- grants
select ok((select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                          and not has_function_privilege('service_role', f, 'execute'))
             from unnest(array['public.owner_get_discovery_status()', 'public.owner_set_discovery(boolean)']) f), 'owner discovery RPCs: authenticated only');
select ok((select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('authenticated', f, 'execute')
                          and not has_function_privilege('anon', f, 'execute'))
             from unnest(array['public.system_refresh_listings()', 'public.system_refresh_availability(uuid)',
               'public.system_refresh_dirty_availability(integer)', 'public.system_refresh_listed_availability()']) f), 'system refresh functions: service_role only');
select ok((select bool_and(not has_function_privilege(r, f, 'execute'))
             from unnest(array['anon', 'authenticated', 'service_role']) r,
                  unnest(array['public.mark_availability_dirty(uuid)', 'public.refresh_discovery_listing(uuid)', 'public.discovery_blockers(uuid)']) f),
  'internal discovery helpers executable by no API role');
select is((select count(*)::int from information_schema.role_table_grants where table_name in ('availability_days', 'availability_dirty')
            and grantee in ('anon', 'authenticated', 'public')), 0, 'availability tables: no client grants');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.availability_days'::regclass, 'public.availability_dirty'::regclass)), 'RLS enabled on availability tables');
select is((select count(*)::int from cron.job where jobname in ('shotbook-listings', 'shotbook-availability-dirty', 'shotbook-availability-listed')), 3, 'three discovery cron jobs');
select is((select schedule from cron.job where jobname = 'shotbook-listings'), '*/5 * * * *', 'shotbook-listings every 5 minutes');

-- ---------------------------------------------------------------- owner_get_discovery_status / owner_set_discovery cơ bản
insert into auth.users (id, email, aud, role, created_at) values (pg_temp.u(330001), 'new@t33.local', 'authenticated', 'authenticated', now() - interval '90 days');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values (pg_temp.u(330001), 'photographer-t33new', 'Thợ mới', '2026-12', now());
insert into auth.users (id, email, aud, role, created_at) values (pg_temp.u(330009), 'cust@t33.local', 'authenticated', 'authenticated', now());
set local role authenticated;
select pg_temp.as_user(pg_temp.u(330001));
create temp table st as select public.owner_get_discovery_status() as j;
grant select on st to authenticated;
select is((select j ->> 'state' from st), 'off', 'status: new photographer is off');
select is((select jsonb_array_length(j -> 'checklist') from st), 10, 'status: checklist lists all 10 codes (§2.6.1)');
select is((select string_agg(c ->> 'code', ',') from st, jsonb_array_elements(j -> 'checklist') c where (c ->> 'ok')::boolean), 'PROFILE_ACTIVE,NOT_RESTRICTED,TERMS_ACCEPTED',
  'status: satisfied items marked ok, the rest missing');
select is((select (j -> 'completeness') from st), '{"done": 0, "total": 8}'::jsonb, 'status: completeness 0/8');
select is((select j -> 'needed' from st), '{"samples": 6}'::jsonb, 'status: needed samples');
select is(public.owner_set_discovery(true) - 'blockedReasons', '{"ok": true, "isListed": false, "state": "paused"}'::jsonb,
  'P28-56 enabling with missing conditions: ok, not listed, state paused (no error)');
select is(jsonb_array_length(public.owner_set_discovery(true) -> 'blockedReasons') > 0, true, 'blockedReasons returned');
select is(public.owner_set_discovery(false), '{"ok": true, "isListed": false, "state": "off", "blockedReasons": ["COVER_APPROVED","SAMPLES_MIN","PACKAGE_ACTIVE","REGION_SET","CATEGORY_SET","BANK_SET","VERIFIED"]}'::jsonb,
  'disabling is always allowed');
select is(pg_temp.err(public.owner_set_discovery(null)), 'VALIDATION', 'null -> VALIDATION');
select pg_temp.as_user(pg_temp.u(330009));
select is(pg_temp.err(public.owner_set_discovery(true)), 'NOT_FOUND', 'a customer without photographer profile -> NOT_FOUND');
reset role;
select is((select count(*)::int from public.notifications_outbox where kind = 'discovery_paused' and user_id = pg_temp.u(330001)), 0, 'P28-56 no discovery_paused when the owner enables with missing conditions');
select is((select count(*)::int from public.audit_log where action = 'discovery_toggled' and subject_owner_id = pg_temp.u(330001)), 3, 'discovery_toggled audited');

-- X17: thợ bị khoá
update public.profiles set status = 'suspended' where id = pg_temp.u(330001);
set local role authenticated;
select pg_temp.as_user(pg_temp.u(330001));
select is(pg_temp.err(public.owner_set_discovery(true)), 'FORBIDDEN', 'X17 suspended photographer cannot enable');
select is((public.owner_set_discovery(false) ->> 'ok')::boolean, true, 'X17 suspended photographer can still disable');
select is(public.owner_get_discovery_status() ->> 'state', 'suspended', 'status: suspended');
reset role;
update public.profiles set status = 'active' where id = pg_temp.u(330001);

-- ---------------------------------------------------------------- thợ đủ điều kiện: hiện + giờ trống (P28-27, P28-31)
select pg_temp.mk_pro(330101, 'photographer-t33p', 'Thợ Pro', 1::smallint, 1::smallint, 1000000);
select is((pg_temp.pp(pg_temp.u(330101))).is_listed, true, 'P28-27 all conditions met + enabled -> is_listed');
select is((pg_temp.pp(pg_temp.u(330101))).blocked_reasons, '{}'::text[], 'blocked_reasons empty');
select is((select count(*)::int > 40 from public.availability_days where owner_id = pg_temp.u(330101)), true, 'listing computes availability_days at once (60-day window)');
select is(((pg_temp.pp(pg_temp.u(330101))).next_free_date is not null), true, 'next_free_date set');
select is((select min_price_vnd || ':' || max_price_vnd || ':' || min_duration_min from public.photographer_public where owner_id = pg_temp.u(330101)),
  '1000000:1000000:60', 'packages_sync_public keeps min/max price and min duration');
insert into public.packages (owner_id, name, price_vnd, duration_min, deposit_percent) values (pg_temp.u(330101), 'Gói dài', 3000000, 240, 30);
select is((select min_price_vnd || ':' || max_price_vnd || ':' || min_duration_min from public.photographer_public where owner_id = pg_temp.u(330101)),
  '1000000:3000000:60', 'price range follows package changes');
delete from public.packages where owner_id = pg_temp.u(330101) and name = 'Gói dài';
set local role authenticated;
select pg_temp.as_user(pg_temp.u(330101));
select is(public.owner_get_discovery_status() ->> 'state', 'live', 'status: live');
select is(public.owner_get_discovery_status() -> 'completeness', '{"done": 7, "total": 8}'::jsonb, 'status: completeness 7/8 (no approved avatar)');
reset role;

-- tụt điều kiện → tự gỡ trong cùng transaction + outbox discovery_paused (P28-27)
update public.profiles set bank_account_no = null where id = pg_temp.u(330101);
select public.refresh_discovery_listing(pg_temp.u(330101));
select is((pg_temp.pp(pg_temp.u(330101))).is_listed, false, 'losing BANK_SET unlists');
select is((pg_temp.pp(pg_temp.u(330101))).blocked_reasons, array['BANK_SET'], 'blocked_reasons = BANK_SET');
select is((select count(*)::int from public.availability_days where owner_id = pg_temp.u(330101)), 0, 'P28-32 unlisting deletes availability_days');
select is((pg_temp.pp(pg_temp.u(330101))).next_free_date is null, true, 'next_free_* cleared');
select is((select payload from public.notifications_outbox where kind = 'discovery_paused' and user_id = pg_temp.u(330101)), '{"codes": ["BANK_SET"]}'::jsonb,
  'discovery_paused with codes only');
update public.profiles set bank_account_no = '0123456789' where id = pg_temp.u(330101);
select public.refresh_discovery_listing(pg_temp.u(330101));
select is((pg_temp.pp(pg_temp.u(330101))).is_listed, true, 'conditions restored -> listed again');
select is((select count(*)::int from public.notifications_outbox where kind = 'discovery_resumed' and user_id = pg_temp.u(330101)), 1, 'discovery_resumed after a pause');
select is((select count(*)::int > 40 from public.availability_days where owner_id = pg_temp.u(330101)), true, 'availability recomputed on listing');
-- một tin discovery_paused / 24 giờ
update public.profiles set bank_account_no = null where id = pg_temp.u(330101);
select public.refresh_discovery_listing(pg_temp.u(330101));
select is((select count(*)::int from public.notifications_outbox where kind = 'discovery_paused' and user_id = pg_temp.u(330101)), 1, 'at most one discovery_paused per 24 hours');
update public.profiles set bank_account_no = '0123456789' where id = pg_temp.u(330101);
select public.refresh_discovery_listing(pg_temp.u(330101));

-- trigger gói: bỏ "gồm gì" → gỡ ngay trong cùng transaction (không chờ cron)
update public.packages set photo_count = null where owner_id = pg_temp.u(330101);
select is((pg_temp.pp(pg_temp.u(330101))).blocked_reasons, array['PACKAGE_ACTIVE'], 'package without inclusions -> PACKAGE_ACTIVE, unlisted at once');
update public.packages set photo_count = 20 where owner_id = pg_temp.u(330101);
-- ảnh mẫu, xác minh, điều khoản, khoá bậc 2
update public.portfolio_media set hidden_by_owner = true where id in (select id from public.portfolio_media where owner_id = pg_temp.u(330101) and id <> (select cover_media_id from public.photographer_public where owner_id = pg_temp.u(330101)) limit 3);
select is(public.refresh_discovery_listing(pg_temp.u(330101)), array['SAMPLES_MIN'], 'hiding samples below 6 (excluding the cover) -> SAMPLES_MIN');
update public.portfolio_media set hidden_by_owner = false where owner_id = pg_temp.u(330101);
update public.photographer_public set verified_at = null where owner_id = pg_temp.u(330101);
select is(public.refresh_discovery_listing(pg_temp.u(330101)), array['VERIFIED'], 'revoked verification -> VERIFIED');
update public.photographer_public set verified_at = now() where owner_id = pg_temp.u(330101);
update public.profiles set terms_version = '2026-11' where id = pg_temp.u(330101);
select is(public.refresh_discovery_listing(pg_temp.u(330101)), array['TERMS_ACCEPTED'], 'old terms -> TERMS_ACCEPTED');
update public.profiles set terms_version = '2026-12' where id = pg_temp.u(330101);
insert into public.moderation_actions (level, kind, subject_type, subject_id, owner_id, reason_code, created_by)
  values (2, 'discovery_hidden', 'profile', pg_temp.u(330101), pg_temp.u(330101), 'X', pg_temp.u(330101));
select is(public.refresh_discovery_listing(pg_temp.u(330101)), array['NOT_RESTRICTED'], 'level-2 discovery_hidden -> NOT_RESTRICTED');
update public.moderation_actions set active = false, revoked_at = now(), revoked_by = created_by where owner_id = pg_temp.u(330101);
select is(public.refresh_discovery_listing(pg_temp.u(330101)), '{}'::text[], 'all restored');

-- hồ sơ bị khoá → gỡ trong cùng transaction (trigger)
update public.profiles set status = 'suspended' where id = pg_temp.u(330101);
select is((pg_temp.pp(pg_temp.u(330101))).is_listed, false, 'suspending the profile unlists in the same transaction');
update public.profiles set status = 'active' where id = pg_temp.u(330101);
select public.refresh_discovery_listing(pg_temp.u(330101));

-- ---------------------------------------------------------------- giờ trống: dirty + refresh (P28-31)
delete from public.availability_dirty;
insert into public.time_off (owner_id, starts_at, ends_at)
  select pg_temp.u(330101), ((current_date + 3)::timestamp at time zone 'Asia/Ho_Chi_Minh'), ((current_date + 4)::timestamp at time zone 'Asia/Ho_Chi_Minh');
select is((select count(*)::int from public.availability_dirty where owner_id = pg_temp.u(330101)), 1, 'time_off change marks the listed photographer dirty');
select is((select count(*)::int from public.availability_days where owner_id = pg_temp.u(330101) and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3), 1,
  'before refresh the old row is still there (≤ 1 minute lag)');
select is(public.system_refresh_dirty_availability(10), 1, 'system_refresh_dirty_availability processes the dirty row');
select is((select count(*)::int from public.availability_dirty), 0, 'dirty row removed');
select is((select count(*)::int from public.availability_days where owner_id = pg_temp.u(330101) and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3), 0,
  'day fully blocked by time_off disappears');
-- hold quá hạn tính là trống; hold còn hạn + đệm không trống (BR-07, BR-03)
insert into public.clients (id, owner_id, name, phone) values (pg_temp.u(330201), pg_temp.u(330101), 'KH', '+84903300001');
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at, status, source,
                             hold_expires_at, privacy_ack_at, privacy_version)
  select pg_temp.u(330101), pg_temp.u(330201), 'KH', '+84903300001', 'Gói', 1000000, 300000,
         (((current_date + 6)::timestamp + time '08:00') at time zone 'Asia/Ho_Chi_Minh'), (((current_date + 6)::timestamp + time '09:00') at time zone 'Asia/Ho_Chi_Minh'),
         'awaiting_deposit', 'public', now() - interval '1 minute', now(), 'v1';
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at, status, source,
                             hold_expires_at, privacy_ack_at, privacy_version)
  select pg_temp.u(330101), pg_temp.u(330201), 'KH', '+84903300001', 'Gói', 1000000, 300000,
         (((current_date + 7)::timestamp + time '08:00') at time zone 'Asia/Ho_Chi_Minh'), (((current_date + 7)::timestamp + time '09:00') at time zone 'Asia/Ho_Chi_Minh'),
         'awaiting_deposit', 'public', now() + interval '1 hour', now(), 'v1';
select public.system_refresh_availability(pg_temp.u(330101));
select is((select to_char(first_free_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') from public.availability_days
            where owner_id = pg_temp.u(330101) and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 6), '08:00', 'P28-31 expired hold counts as free (BR-07)');
select is((select to_char(first_free_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') >= '09:00' from public.availability_days
            where owner_id = pg_temp.u(330101) and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 7), true, 'P28-31 live hold + buffer is not free');
select is((select max_free_block_min from public.availability_days where owner_id = pg_temp.u(330101) and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 8), 600, 'free day: block = whole 10-hour window');
update public.photographer_public set min_duration_min = 660 where owner_id = pg_temp.u(330101);
select public.system_refresh_availability(pg_temp.u(330101));
select is((select count(*)::int from public.availability_days where owner_id = pg_temp.u(330101)), 0, 'days with no block >= min duration are not written');
update public.photographer_public set min_duration_min = 60 where owner_id = pg_temp.u(330101);
select public.system_refresh_availability(pg_temp.u(330101));
select is((select count(*)::int > 0 from public.availability_days where owner_id = pg_temp.u(330101) and day < (now() at time zone 'Asia/Ho_Chi_Minh')::date), false, 'no past days');

-- hold công khai cùng nguồn quá hạn (BR-81 chờ duyệt quá hạn cũng trống)
-- cron dọn thợ không còn listed + system_refresh_listings sửa dữ liệu lệch
update public.photographer_public set is_listed = true where owner_id = pg_temp.u(330001);   -- giả lập dữ liệu lệch (thợ còn thiếu điều kiện)
select ok(public.system_refresh_listings() >= 1, 'P28-27 system_refresh_listings runs');
select is((pg_temp.pp(pg_temp.u(330001))).is_listed, false, 'P28-27 system_refresh_listings repairs drifted is_listed');
select is(public.system_refresh_listed_availability() >= 1, true, 'system_refresh_listed_availability runs for listed photographers');

-- thợ không tự ghi is_listed / verified_at / rating (P28-28)
set local role authenticated;
select pg_temp.as_user(pg_temp.u(330101));
select throws_ok($$update public.photographer_public set is_listed = true$$, '42501', null, 'P28-28 photographer cannot write is_listed');
select throws_ok($$update public.photographer_public set verified_at = now()$$, '42501', null, 'P28-28 photographer cannot write verified_at');
select throws_ok($$select * from public.availability_days$$, '42501', null, 'authenticated cannot read availability_days');
select is(public.owner_set_discovery(false) ->> 'state', 'off', 'owner turns discovery off');
reset role;
select is((select count(*)::int from public.availability_days where owner_id = pg_temp.u(330101)), 0, 'P28-32 turning discovery off removes availability_days');
select is((select count(*)::int from public.notifications_outbox where kind = 'discovery_paused' and user_id = pg_temp.u(330101)), 1, 'owner-initiated off does not send discovery_paused');
-- xoá tài khoản: gỡ ngay, không gửi tin
select pg_temp.mk_pro(330102, 'photographer-t33q', 'Thợ Xoá', 2::smallint, 1::smallint, 900000);
select is((pg_temp.pp(pg_temp.u(330102))).is_listed, true, 'second photographer listed');
update public.profiles set status = 'deleted', deleted_at = now() where id = pg_temp.u(330102);
select is((select is_listed::text || ':' || discovery_enabled::text from public.photographer_public where owner_id = pg_temp.u(330102)), 'false:false',
  'account deletion: unlisted and discovery switched off at once (§8)');
select is((select count(*)::int from public.availability_days where owner_id = pg_temp.u(330102)), 0, 'account deletion: availability_days removed');
select is((select count(*)::int from public.notifications_outbox where kind = 'discovery_paused' and user_id = pg_temp.u(330102)), 0, 'account deletion sends no discovery_paused');

select * from finish();
rollback;
