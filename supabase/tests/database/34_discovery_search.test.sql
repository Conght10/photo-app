-- Bước H `discovery` — tìm kiếm, trang chủ khám phá, busy batch (docs/28 §4.2, §4.3, §4.6; P28-25, P28-29, P28-30, P28-33 phần SQL; A6, X14).
begin;
create extension if not exists pgtap with schema extensions;
select plan(68);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;
create function pg_temp.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.mk_pro(p_n integer, p_slug text, p_name text, p_region smallint, p_cat smallint, p_price bigint, p_enabled boolean default true)
returns uuid language plpgsql as $$
declare
  v_id uuid := pg_temp.u(p_n);
  v_cover uuid;
begin
  insert into auth.users (id, email, aud, role, created_at) values (v_id, 'o' || p_n || '@t34.local', 'authenticated', 'authenticated', now() - interval '90 days');
  insert into public.profiles (id, slug, display_name, bio, phone, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name)
  values (v_id, p_slug, p_name, 'Giới thiệu dài của thợ', '+84900340' || lpad(p_n::text, 3, '0'), '2026-12', now(), '970436', '0123456' || p_n, 'NGUYEN VAN A');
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
create function pg_temp.slugs(j jsonb) returns text language sql as $$
  select coalesce(string_agg(i ->> 'slug', ',' order by o), '') from jsonb_array_elements(j -> 'items') with ordinality t(i, o)
$$;
create function pg_temp.sorted(j jsonb) returns text language sql as $$
  select coalesce(string_agg(i ->> 'slug', ',' order by i ->> 'slug'), '') from jsonb_array_elements(j -> 'items') t(i)
$$;

-- A,B: Hà Nội (1); C: TP.HCM (2); D: tắt Khám phá; E: bị khoá; F: thiếu bank (không đủ điều kiện)
select pg_temp.mk_pro(340001, 'photographer-t34a', 'Nguyễn Minh Anh', 1::smallint, 1::smallint, 1000000);
select pg_temp.mk_pro(340002, 'photographer-t34b', 'Trần Quốc Bảo', 1::smallint, 2::smallint, 2000000);
select pg_temp.mk_pro(340003, 'photographer-t34c', 'Lê Thu Hà', 2::smallint, 1::smallint, 500000);
select pg_temp.mk_pro(340004, 'photographer-t34d', 'Phạm Dương Tắt', 1::smallint, 1::smallint, 700000, false);
select pg_temp.mk_pro(340005, 'photographer-t34e', 'Hoàng Bị Khoá', 1::smallint, 1::smallint, 800000);
update public.profiles set status = 'suspended' where id = pg_temp.u(340005);
select pg_temp.mk_pro(340006, 'photographer-t34f', 'Đỗ Thiếu Bank', 1::smallint, 1::smallint, 900000);
update public.profiles set bank_account_no = null where id = pg_temp.u(340006);
select public.refresh_discovery_listing(pg_temp.u(340006));
select public.refresh_discovery_listing(pg_temp.u(340005));

-- ---------------------------------------------------------------- grants
select ok((select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('authenticated', f, 'execute')
                          and not has_function_privilege('anon', f, 'execute'))
             from unnest(array['public.public_search_photographers(text,smallint,smallint[],date,bigint,bigint,jsonb,integer,text,boolean)',
               'public.public_discover_home(smallint)', 'public.public_get_busy_batch(text[],timestamptz,timestamptz)']) f),
  'public_* discovery reads: service_role only (spec §4.3)');
select ok((select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                          and not has_function_privilege('service_role', f, 'execute'))
             from unnest(array['public.customer_search_photographers(text,smallint,smallint[],date,bigint,bigint,jsonb,integer,text,boolean)',
               'public.customer_discover_home(smallint)', 'public.customer_get_busy_batch(text[],timestamptz,timestamptz)']) f),
  'customer_* wrappers: authenticated only');
select ok((select bool_and(not has_function_privilege(r, f, 'execute'))
             from unnest(array['anon', 'authenticated', 'service_role']) r,
                  unnest(array['public.internal_discovery_item(uuid)',
                    'public.internal_discover_candidates(text,smallint,smallint[],date,bigint,bigint,text,date)']) f), 'internal discovery helpers: no API role');
select is((select count(*)::int from pg_indexes where indexname in ('photographer_public_next_free', 'photographer_public_price', 'photographer_public_search_trgm',
            'photographer_regions_region', 'availability_days_day')), 5, '§4.5 indexes present');

-- ---------------------------------------------------------------- validation (P28-29)
select is(pg_temp.err(public.public_search_photographers()), 'VALIDATION', 'no query and no region -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_query => 'a')), 'VALIDATION', 'query shorter than 2 chars -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_query => repeat('a', 61))), 'VALIDATION', 'query longer than 60 chars -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_limit => 21)), 'VALIDATION', 'limit 21 -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_limit => 0)), 'VALIDATION', 'limit 0 -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_sort => 'rating')), 'VALIDATION', 'no rating sort -> VALIDATION (A6)');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_category_ids => array[1,2,3,4,5]::smallint[])), 'VALIDATION', 'more than 4 categories -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_date => current_date - 3)), 'VALIDATION', 'past date -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_date => current_date + 80)), 'VALIDATION', 'date beyond 60 days -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_budget_min => 5000000, p_budget_max => 100)), 'VALIDATION', 'budget min > max -> VALIDATION');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_budget_max => 2000000000)), 'VALIDATION', 'budget above 1 billion -> VALIDATION');

-- ---------------------------------------------------------------- lọc cứng
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint)), 'photographer-t34a,photographer-t34b',
  'P28-29 region 1: only listed active photographers (no unlisted / suspended / missing bank)');
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 2::smallint)), 'photographer-t34c', 'region 2');
select is(public.public_search_photographers(p_region_id => 5::smallint) -> 'items', '[]'::jsonb, 'P28-29 region without photographers -> empty items, ok');
select is((public.public_search_photographers(p_region_id => 5::smallint) ->> 'ok')::boolean, true, 'empty region is not an error (D18)');
select is(pg_temp.sorted(public.public_search_photographers(p_query => 'Minh Ánh')), 'photographer-t34a', 'query is accent- and case-insensitive (unaccent)');
select is(pg_temp.sorted(public.public_search_photographers(p_query => 'tran quoc')), 'photographer-t34b', 'query matches display name without accents');
select is(pg_temp.sorted(public.public_search_photographers(p_query => 'chup dep')), 'photographer-t34a,photographer-t34b,photographer-t34c', 'query matches tagline across regions');
select is(pg_temp.sorted(public.public_search_photographers(p_query => 'bi khoa')), '', 'suspended photographer is not searchable');
select is(pg_temp.sorted(public.public_search_photographers(p_query => '100%')), '', 'LIKE wildcards in the query are escaped');
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint, p_category_ids => array[2]::smallint[])), 'photographer-t34b', 'category filter');
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint, p_category_ids => array[1,2]::smallint[])), 'photographer-t34a,photographer-t34b', 'category filter: at least one of the set');
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint, p_budget_min => 1500000, p_budget_max => 3000000)), 'photographer-t34b', 'budget filter on active packages');
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint, p_budget_max => 1200000)), 'photographer-t34a', 'budget filter with only a max');
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint, p_date => current_date + 3)), 'photographer-t34a,photographer-t34b', 'date filter: both free');
insert into public.time_off (owner_id, starts_at, ends_at)
  select pg_temp.u(340002), ((current_date + 3)::timestamp at time zone 'Asia/Ho_Chi_Minh'), ((current_date + 4)::timestamp at time zone 'Asia/Ho_Chi_Minh');
select public.system_refresh_dirty_availability(10);
select is(pg_temp.sorted(public.public_search_photographers(p_region_id => 1::smallint, p_date => (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3)), 'photographer-t34a',
  'date filter: a day off removes the photographer');

-- ---------------------------------------------------------------- sắp xếp + phân trang (P28-30, X14)
select is(pg_temp.slugs(public.public_search_photographers(p_region_id => 1::smallint, p_sort => 'price_asc')), 'photographer-t34a,photographer-t34b', 'price_asc');
select is(pg_temp.slugs(public.public_search_photographers(p_region_id => 1::smallint, p_sort => 'price_desc')), 'photographer-t34b,photographer-t34a', 'price_desc');
select is(pg_temp.slugs(public.public_search_photographers(p_region_id => 1::smallint)), pg_temp.slugs(public.public_search_photographers(p_region_id => 1::smallint)),
  'P28-30 order is stable between calls on the same day');
select is(public.public_search_photographers(p_region_id => 1::smallint) ->> 'rankingVersion', 'a6-v1', 'rankingVersion returned (BR-74)');
create temp table pg1 as select public.public_search_photographers(p_region_id => 1::smallint, p_limit => 1) as j;
create temp table pg2 as select public.public_search_photographers(p_region_id => 1::smallint, p_limit => 1, p_cursor => (select j -> 'nextCursor' from pg1)) as j;
select is((select (j ->> 'hasMore')::boolean from pg1), true, 'pagination: first page hasMore');
select is((select (j ->> 'hasMore')::boolean from pg2), false, 'pagination: last page hasMore = false');
select is((select pg_temp.sorted(jsonb_build_object('items', (pg1.j -> 'items') || (pg2.j -> 'items'))) from pg1, pg2), 'photographer-t34a,photographer-t34b',
  'pagination: pages cover each photographer once, no overlap');
select is((select j -> 'nextCursor' ->> 'n' from pg1), '1', 'cursor carries the page count');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_cursor => '{"d":"2026-12-20","h":"x","o":"00000000-0000-0000-0000-000000000001","s":"2026-12-20","n":11,"k":"soonest"}')), 'VALIDATION', 'P28-29 cursor n > 10 blocked');
select is(public.public_search_photographers(p_region_id => 1::smallint, p_cursor => '{"d":"2026-12-20","h":"x","o":"00000000-0000-0000-0000-000000000001","s":"2026-12-20","n":10,"k":"soonest"}') -> 'items', '[]'::jsonb, 'cursor at the 10-page limit returns nothing');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_sort => 'price_asc', p_cursor => (select j -> 'nextCursor' from pg1))), 'VALIDATION', 'cursor sort key must match p_sort');
select is(pg_temp.err(public.public_search_photographers(p_region_id => 1::smallint, p_cursor => '{"junk":1}')), 'VALIDATION', 'malformed cursor -> VALIDATION');
-- tổng số bị chặn trần (X14)
select is(public.public_search_photographers(p_region_id => 1::smallint, p_limit => 1, p_with_count => true) - 'items' - 'nextCursor' - 'rankingVersion',
  '{"ok": true, "hasMore": true, "totalCount": 2, "totalCapped": false}'::jsonb, 'p_with_count returns capped totalCount on the first page');
select is(public.public_search_photographers(p_region_id => 1::smallint) ? 'totalCount', false, 'no total unless requested');
select is((select j ? 'totalCount' from (select public.public_search_photographers(p_region_id => 1::smallint, p_limit => 1, p_with_count => true,
  p_cursor => (select j -> 'nextCursor' from pg1)) as j) x), false, 'no total on later pages');

-- ---------------------------------------------------------------- nội dung thẻ (tối thiểu hoá)
update public.photographer_public set rating_count = 3, rating_sum = 14 where owner_id = pg_temp.u(340001);
create temp table card as select i as j from jsonb_array_elements(public.public_search_photographers(p_query => 'minh anh') -> 'items') i;
select is((select j ->> 'displayName' from card), 'Nguyễn Minh Anh', 'card: displayName');
select is((select j -> 'rating' from card), '{"avg": 4.7, "count": 3}'::jsonb, 'card: rating only with >= 3 reviews');
select is((select j ->> 'minPriceVnd' from card), '1000000', 'card: minPriceVnd');
select is((select (j -> 'cover' ->> 'blurhash') is not null from card), true, 'card: cover with blurhash');
select is((select j ->> 'verified' from card), 'true', 'card: verified');
select is((select j -> 'categories' from card), '["chan-dung"]'::jsonb, 'card: categories');
select is((select position('0123456' in j::text) + position('+8490' in j::text) + position('Giới thiệu dài' in j::text) + position('owner' in lower(j::text)) from card), 0,
  'P28-29 card has no bank account, phone, bio or owner id');
select is((select j -> 'rating' is null from (select i as j from jsonb_array_elements(public.public_search_photographers(p_query => 'tran quoc') -> 'items') i) x), true,
  'card: no rating below 3 reviews');

-- ---------------------------------------------------------------- trang chủ khám phá
select is((select jsonb_agg(g ->> 'kind' order by o) from jsonb_array_elements(public.public_discover_home(1::smallint) -> 'groups') with ordinality t(g, o)),
  '["weekend", "category", "category"]'::jsonb, 'home: weekend + one group per category with listed photographers');
select is((select count(*)::int from jsonb_array_elements(public.public_discover_home(1::smallint) -> 'groups') g, jsonb_array_elements(g -> 'items') i
            where i ->> 'slug' in ('photographer-t34c', 'photographer-t34d', 'photographer-t34e', 'photographer-t34f')), 0, 'home: region filter + only listed photographers');
select is(public.public_discover_home(99::smallint) -> 'groups', '[]'::jsonb, 'home: unknown region -> empty groups');
select is((select max(jsonb_array_length(g -> 'items')) <= 8 from jsonb_array_elements(public.public_discover_home() -> 'groups') g), true, 'home: at most 8 cards per group');

-- ---------------------------------------------------------------- busy batch
select is((select jsonb_agg(i ->> 'slug' order by i ->> 'slug') from jsonb_array_elements(public.public_get_busy_batch(
  array['photographer-t34a', 'photographer-t34d', 'nope', 'photographer-t34b', 'photographer-t34a'], now(), now() + interval '7 days') -> 'items') i),
  '["photographer-t34a", "photographer-t34b"]'::jsonb, 'busy batch: only listed photographers, de-duplicated');
select is((select (i ? 'rules') and (i ? 'busy') and (i ? 'timeZone') and (i ? 'bufferMin') and (i ? 'minNoticeHours') and (i ? 'minDurationMin') and not (i ? 'ok')
             from jsonb_array_elements(public.public_get_busy_batch(array['photographer-t34a'], now(), now() + interval '7 days') -> 'items') i), true,
  'busy batch: same keys as public_get_busy + minDurationMin');
select is((select position('owner' in lower(i::text)) + position('+8490' in i::text) from jsonb_array_elements(public.public_get_busy_batch(array['photographer-t34a'], now(), now() + interval '7 days') -> 'items') i), 0, 'busy batch: no owner id / phone');
select is(pg_temp.err(public.public_get_busy_batch(array[]::text[], now(), now() + interval '7 days')), 'VALIDATION', 'busy batch: empty slugs');
select is(pg_temp.err(public.public_get_busy_batch((select array_agg('s' || g) from generate_series(1, 21) g), now(), now() + interval '7 days')), 'VALIDATION', 'busy batch: more than 20 slugs');
select is(pg_temp.err(public.public_get_busy_batch(array['photographer-t34a'], now(), now() + interval '15 days')), 'VALIDATION', 'busy batch: range > 14 days');
select is(pg_temp.err(public.public_get_busy_batch(array['photographer-t34a'], now() + interval '50 days', now() + interval '70 days')), 'VALIDATION', 'busy batch: beyond 60 days');

-- ---------------------------------------------------------------- bản bọc cho app
set local role authenticated;
select pg_temp.as_user(pg_temp.u(340001));
select is(pg_temp.sorted(public.customer_search_photographers(p_region_id => 2::smallint)), 'photographer-t34c', 'customer_search_photographers delegates');
select is(jsonb_array_length(public.customer_discover_home(1::smallint) -> 'groups') >= 1, true, 'customer_discover_home delegates');
select is(jsonb_array_length(public.customer_get_busy_batch(array['photographer-t34a'], now(), now() + interval '3 days') -> 'items'), 1, 'customer_get_busy_batch delegates');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(pg_temp.err(public.customer_search_photographers(p_region_id => 1::smallint)), 'ACCOUNT_REQUIRED', 'customer wrappers need a session');
reset role;

select * from finish();
rollback;
