-- Bước H `discovery` — phần 3/4 (docs/28 §4.2, §4.3, §4.5, §4.6; P28-29, P28-30, P28-33 phần SQL; A6, X14):
-- public_search_photographers, public_discover_home, public_get_busy_batch (service_role, cho Route web) và bản bọc
-- customer_* (authenticated, rate limit theo uid) cho app — cùng mẫu customer_get_photographer_page.
-- NOTE(P6): customer_search_photographers / customer_discover_home / customer_get_busy_batch KHÔNG có trong docs/28 (spec chỉ có Route
-- service_role); thêm theo mẫu P4 để app gọi Supabase trực tiếp như các trang thợ. Không mở cho anon.

-- ============================================================ chỉ mục §4.5
create index photographer_public_next_free on public.photographer_public (next_free_date, owner_id) where is_listed;
create index photographer_public_price on public.photographer_public (min_price_vnd, owner_id) where is_listed;
-- photographer_categories (category_id, owner_id), photographer_regions (region_id, owner_id), packages (owner_id, price_vnd) where active
-- đã có từ bước A/B/C (kiểm tra bằng pgTAP).

-- ============================================================ thẻ kết quả (tối thiểu hoá §4.2)
create function public.internal_discovery_item(p_owner uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'slug', p.slug, 'displayName', p.display_name, 'tagline', pp.tagline,
    'avatar', (select jsonb_build_object('mediaId', m.id) from public.portfolio_media m
                where m.id = pp.avatar_media_id and m.kind = 'avatar' and m.status = 'approved'
                  and not m.hidden_by_owner and not m.hidden_by_operator),
    'cover', (select jsonb_build_object('mediaId', m.id, 'blurhash', m.blurhash, 'width', m.width, 'height', m.height)
                from public.portfolio_media m
               where m.id = pp.cover_media_id and m.status = 'approved' and not m.hidden_by_owner and not m.hidden_by_operator),
    'regions', (select coalesce(jsonb_agg(g.name order by r.is_primary desc, g.sort_order), '[]'::jsonb)
                  from public.photographer_regions r join public.regions g on g.id = r.region_id
                 where r.owner_id = pp.owner_id and g.active),
    'categories', (select coalesce(jsonb_agg(c.slug order by c.sort_order), '[]'::jsonb)
                     from public.photographer_categories pc join public.shoot_categories c on c.id = pc.category_id
                    where pc.owner_id = pp.owner_id and c.active),
    'categoryNames', (select coalesce(jsonb_agg(c.name order by c.sort_order), '[]'::jsonb)
                        from public.photographer_categories pc join public.shoot_categories c on c.id = pc.category_id
                       where pc.owner_id = pp.owner_id and c.active),
    'styles', to_jsonb(pp.style_slugs),
    'minPriceVnd', pp.min_price_vnd,
    'verified', pp.verified_at is not null,
    'rating', case when pp.rating_count >= 3 then jsonb_build_object(
                'count', pp.rating_count, 'avg', round(pp.rating_sum::numeric / pp.rating_count, 1)) end,
    'nextFreeDate', pp.next_free_date))
  from public.photographer_public pp join public.profiles p on p.id = pp.owner_id
 where pp.owner_id = p_owner
$$;
revoke all on function public.internal_discovery_item(uuid) from public, anon, authenticated, service_role;

-- ============================================================ ứng viên đã lọc cứng + khoá sắp xếp (§4.2)
-- k1: khoá nhóm tăng dần theo kiểu sắp xếp; h: băm ngẫu nhiên ổn định theo ngày (A6); kd: giá trị hiển thị của k1 cho cursor.
create function public.internal_discover_candidates(
  p_like text, p_region smallint, p_cats smallint[], p_date date, p_bmin bigint, p_bmax bigint, p_sort text, p_seed date
) returns table (owner_id uuid, k1 bigint, h text, price bigint, kd text)
language sql stable security definer set search_path = public, pg_temp as $$
  select pp.owner_id,
         case p_sort
           when 'soonest' then case when p_date is not null then extract(epoch from ad.first_free_at)::bigint
                                    else (coalesce(pp.next_free_date, date '9999-12-31') - date '1970-01-01')::bigint end
           when 'price_asc' then coalesce(pp.min_price_vnd, 9000000000000000000)
           else coalesce(-pp.min_price_vnd, 9000000000000000000) end,
         md5(pp.owner_id::text || p_seed::text),
         pp.min_price_vnd,
         case when p_date is not null then ad.first_free_at::text else coalesce(pp.next_free_date, date '9999-12-31')::text end
    from public.photographer_public pp
    join public.profiles pr on pr.id = pp.owner_id and pr.status = 'active'
    left join public.availability_days ad on p_date is not null and ad.owner_id = pp.owner_id and ad.day = p_date
   where pp.is_listed
     and (p_date is null or (ad.owner_id is not null and ad.max_free_block_min >= coalesce(pp.min_duration_min, 0)))
     and (p_like is null or pp.search_text like p_like escape '\')
     and (p_region is null or exists (select 1 from public.photographer_regions r where r.owner_id = pp.owner_id and r.region_id = p_region))
     and (p_cats is null or exists (select 1 from public.photographer_categories c where c.owner_id = pp.owner_id and c.category_id = any (p_cats)))
     and (p_bmin is null or exists (select 1 from public.packages k where k.owner_id = pp.owner_id and k.active
                                     and k.price_vnd between p_bmin and p_bmax))
$$;
revoke all on function public.internal_discover_candidates(text, smallint, smallint[], date, bigint, bigint, text, date)
  from public, anon, authenticated, service_role;

-- ============================================================ public_search_photographers
create function public.public_search_photographers(
  p_query text default null, p_region_id smallint default null, p_category_ids smallint[] default null,
  p_date date default null, p_budget_min bigint default null, p_budget_max bigint default null,
  p_cursor jsonb default null, p_limit integer default 12, p_sort text default 'soonest', p_with_count boolean default false
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := coalesce(p_limit, 12);
  v_sort text := coalesce(p_sort, 'soonest');
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_q text;
  v_like text;
  v_cats smallint[] := case when p_category_ids is null or cardinality(p_category_ids) = 0 then null else p_category_ids end;
  v_bmin bigint;
  v_bmax bigint;
  v_seed date := v_today;
  v_n integer := 0;
  v_ck1 bigint;
  v_ch text;
  v_co uuid;
  v_items jsonb := '[]'::jsonb;
  v_cnt integer := 0;
  v_more boolean := false;
  v_next jsonb;
  v_total integer;
  r record;
  v_last record;
begin
  if v_sort not in ('soonest', 'price_asc', 'price_desc') or v_limit < 1 or v_limit > 20 then
    return public.rpc_error('VALIDATION');
  end if;
  v_q := nullif(btrim(coalesce(p_query, '')), '');
  if v_q is not null then
    if char_length(v_q) > 60 then return public.rpc_error('VALIDATION'); end if;
    v_q := btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, v_q)), '\s+', ' ', 'g'));
    if char_length(v_q) < 2 then return public.rpc_error('VALIDATION'); end if;
    v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  if v_q is null and p_region_id is null then
    return public.rpc_error('VALIDATION');
  end if;
  if v_cats is not null and cardinality(v_cats) > 4 then
    return public.rpc_error('VALIDATION');
  end if;
  if p_date is not null and (p_date < v_today or p_date > v_today + 59) then
    return public.rpc_error('VALIDATION');
  end if;
  if p_budget_min is not null or p_budget_max is not null then
    v_bmin := coalesce(p_budget_min, 0);
    v_bmax := coalesce(p_budget_max, 1000000000);
    if v_bmin < 0 or v_bmin > v_bmax or v_bmax > 1000000000 then
      return public.rpc_error('VALIDATION');
    end if;
  end if;

  if p_cursor is not null then
    begin
      v_seed := (p_cursor ->> 's')::date;
      v_n := (p_cursor ->> 'n')::integer;
      v_ch := p_cursor ->> 'h';
      v_co := (p_cursor ->> 'o')::uuid;
      if p_cursor ->> 'k' is distinct from v_sort or v_seed is null or v_ch is null or v_co is null or v_n < 0 or v_n > 10 then
        return public.rpc_error('VALIDATION');
      end if;
      v_ck1 := case v_sort
        when 'soonest' then case when p_date is not null then extract(epoch from (p_cursor ->> 'd')::timestamptz)::bigint
                                 else ((p_cursor ->> 'd')::date - date '1970-01-01')::bigint end
        when 'price_asc' then coalesce((p_cursor ->> 'p')::bigint, 9000000000000000000)
        else coalesce(-(p_cursor ->> 'p')::bigint, 9000000000000000000) end;
    exception when others then
      return public.rpc_error('VALIDATION');
    end;
    if v_n = 10 then   -- hết hạn mức 10 trang (§4.6)
      return jsonb_build_object('ok', true, 'items', '[]'::jsonb, 'hasMore', false, 'rankingVersion', 'a6-v1');
    end if;
  end if;

  for r in
    select c.* from public.internal_discover_candidates(v_like, p_region_id, v_cats, p_date, v_bmin, v_bmax, v_sort, v_seed) c
     where v_ck1 is null or (c.k1, c.h, c.owner_id) > (v_ck1, v_ch, v_co)
     order by c.k1, c.h, c.owner_id
     limit v_limit + 1
  loop
    v_cnt := v_cnt + 1;
    if v_cnt > v_limit then
      v_more := true;
      exit;
    end if;
    v_items := v_items || jsonb_build_array(public.internal_discovery_item(r.owner_id));
    v_last := r;
  end loop;

  v_more := v_more and v_n + 1 < 10;
  if v_more then
    v_next := jsonb_build_object('d', v_last.kd, 'h', v_last.h, 'o', v_last.owner_id, 's', v_seed, 'n', v_n + 1, 'k', v_sort)
              || case when v_sort <> 'soonest' and v_last.price is not null then jsonb_build_object('p', v_last.price) else '{}'::jsonb end;
  end if;

  if coalesce(p_with_count, false) and p_cursor is null then
    select count(*) into v_total from (
      select 1 from public.internal_discover_candidates(v_like, p_region_id, v_cats, p_date, v_bmin, v_bmax, v_sort, v_seed) limit 201) t;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'ok', true, 'items', v_items, 'hasMore', v_more, 'nextCursor', v_next, 'rankingVersion', 'a6-v1',
    'totalCount', case when v_total is not null then least(v_total, 200) end,
    'totalCapped', case when v_total is not null then v_total > 200 end));
end $$;

-- ============================================================ public_discover_home (§4.3)
create function public.public_discover_home(p_region_id smallint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_dow integer := extract(dow from (now() at time zone 'Asia/Ho_Chi_Minh')::date)::integer;
  v_days date[];
  v_groups jsonb := '[]'::jsonb;
  v_items jsonb;
  c record;
begin
  if p_region_id is not null and not exists (select 1 from public.regions where id = p_region_id and active) then
    return jsonb_build_object('ok', true, 'groups', '[]'::jsonb, 'rankingVersion', 'a6-v1');   -- D18: khu vực không có thợ → rỗng
  end if;
  -- cuối tuần sắp tới: thứ Bảy + Chủ nhật; ngày Chủ nhật tính cả hôm nay và cuối tuần kế tiếp (hôm nay thường đã hết giờ nhận)
  v_days := case when v_dow = 0 then array[v_today, v_today + 6, v_today + 7]
                 else array[v_today + ((6 - v_dow + 7) % 7), v_today + ((6 - v_dow + 7) % 7) + 1] end;

  select coalesce(jsonb_agg(public.internal_discovery_item(x.owner_id) order by x.h, x.owner_id), '[]'::jsonb) into v_items
    from (select pp.owner_id, md5(pp.owner_id::text || v_today::text) as h
            from public.photographer_public pp join public.profiles pr on pr.id = pp.owner_id and pr.status = 'active'
           where pp.is_listed
             and (p_region_id is null or exists (select 1 from public.photographer_regions r where r.owner_id = pp.owner_id and r.region_id = p_region_id))
             and exists (select 1 from public.availability_days ad where ad.owner_id = pp.owner_id and ad.day = any (v_days) and ad.day >= v_today)
           order by md5(pp.owner_id::text || v_today::text), pp.owner_id limit 8) x;
  if jsonb_array_length(v_items) > 0 then
    v_groups := v_groups || jsonb_build_array(jsonb_build_object('kind', 'weekend', 'items', v_items));
  end if;

  for c in
    select sc.id, sc.slug, sc.name from public.shoot_categories sc where sc.active
     order by sc.sort_order limit 12
  loop
    select coalesce(jsonb_agg(public.internal_discovery_item(x.owner_id) order by x.dd, x.h, x.owner_id), '[]'::jsonb) into v_items
      from (select pp.owner_id, coalesce(pp.next_free_date, date '9999-12-31') as dd, md5(pp.owner_id::text || v_today::text) as h
              from public.photographer_public pp join public.profiles pr on pr.id = pp.owner_id and pr.status = 'active'
             where pp.is_listed
               and exists (select 1 from public.photographer_categories pc where pc.owner_id = pp.owner_id and pc.category_id = c.id)
               and (p_region_id is null or exists (select 1 from public.photographer_regions r where r.owner_id = pp.owner_id and r.region_id = p_region_id))
             order by coalesce(pp.next_free_date, date '9999-12-31'), md5(pp.owner_id::text || v_today::text), pp.owner_id limit 8) x;
    if jsonb_array_length(v_items) > 0 then
      v_groups := v_groups || jsonb_build_array(jsonb_build_object('kind', 'category', 'categoryId', c.id, 'slug', c.slug,
                                                                   'name', c.name, 'items', v_items));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'groups', v_groups, 'rankingVersion', 'a6-v1');
end $$;

-- ============================================================ public_get_busy_batch (§4.3)
create function public.public_get_busy_batch(p_slugs text[], p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_slugs text[];
  v_items jsonb := '[]'::jsonb;
  s text;
  r jsonb;
  v_min integer;
begin
  if p_slugs is null or cardinality(p_slugs) = 0 or p_from is null or p_to is null or p_to <= p_from
     or p_to - p_from > interval '14 days' or p_from < now() - interval '1 day' or p_to > now() + interval '61 days' then
    return public.rpc_error('VALIDATION');
  end if;
  select array_agg(distinct x) into v_slugs from unnest(p_slugs) x;
  if cardinality(v_slugs) > 20 or exists (select 1 from unnest(v_slugs) x where x is null or char_length(x) > 60) then
    return public.rpc_error('VALIDATION');
  end if;
  foreach s in array v_slugs loop
    select pp.min_duration_min into v_min
      from public.profiles p join public.photographer_public pp on pp.owner_id = p.id
     where p.slug = s and p.status = 'active' and pp.is_listed;
    if not found then
      continue;     -- thợ không is_listed: bỏ qua, không lộ khác biệt với slug không tồn tại
    end if;
    r := public.public_get_busy(s, p_from, p_to);
    if (r ->> 'ok')::boolean is true then
      v_items := v_items || jsonb_build_array(jsonb_strip_nulls((r - 'ok') || jsonb_build_object('slug', s, 'minDurationMin', v_min)));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'items', v_items);
end $$;

-- ============================================================ bản bọc cho app (authenticated; kể cả phiên ẩn danh)
create function public.customer_search_photographers(
  p_query text default null, p_region_id smallint default null, p_category_ids smallint[] default null,
  p_date date default null, p_budget_min bigint default null, p_budget_max bigint default null,
  p_cursor jsonb default null, p_limit integer default 12, p_sort text default 'soonest', p_with_count boolean default false
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if not public.system_rate_limit('csearch:' || v_uid::text, 60, 60) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 60);
  end if;
  return public.public_search_photographers(p_query, p_region_id, p_category_ids, p_date, p_budget_min, p_budget_max,
                                            p_cursor, p_limit, p_sort, p_with_count);
end $$;

create function public.customer_discover_home(p_region_id smallint default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if not public.system_rate_limit('cdiscover:' || v_uid::text, 60, 60) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 60);
  end if;
  return public.public_discover_home(p_region_id);
end $$;

create function public.customer_get_busy_batch(p_slugs text[], p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if not public.system_rate_limit('cbusy:' || v_uid::text, 30, 60) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 60);
  end if;
  return public.public_get_busy_batch(p_slugs, p_from, p_to);
end $$;

-- ============================================================ grants
revoke all on function
  public.public_search_photographers(text, smallint, smallint[], date, bigint, bigint, jsonb, integer, text, boolean),
  public.public_discover_home(smallint), public.public_get_busy_batch(text[], timestamptz, timestamptz),
  public.customer_search_photographers(text, smallint, smallint[], date, bigint, bigint, jsonb, integer, text, boolean),
  public.customer_discover_home(smallint), public.customer_get_busy_batch(text[], timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function
  public.public_search_photographers(text, smallint, smallint[], date, bigint, bigint, jsonb, integer, text, boolean),
  public.public_discover_home(smallint), public.public_get_busy_batch(text[], timestamptz, timestamptz)
  to service_role;
grant execute on function
  public.customer_search_photographers(text, smallint, smallint[], date, bigint, bigint, jsonb, integer, text, boolean),
  public.customer_discover_home(smallint), public.customer_get_busy_batch(text[], timestamptz, timestamptz)
  to authenticated;
