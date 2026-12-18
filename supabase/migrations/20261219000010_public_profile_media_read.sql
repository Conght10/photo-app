-- Bước C — phần 5/5: đọc công khai (docs/28 §4.3, §5.5). Chỉ THÊM khoá cho public_get_profile (khoá cũ giữ nguyên, app/web cũ
-- bỏ qua khoá lạ); thêm public_get_media. Ảnh chỉ hiện khi status = 'approved' và không bị ẩn (BR-57).
-- Đường dẫn ảnh trả về là tương đối so với bucket `portfolio-public`: `{mediaId}/w{480|1080|1920}.webp`; phía gọi ghép
-- `{STORAGE_PUBLIC_URL}/portfolio-public/` (docs/28 §3.2). Không có owner_id/đường dẫn của thợ.

create function public.internal_public_media_json(m public.portfolio_media) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', m.id, 'width', m.width, 'height', m.height, 'blurhash', m.blurhash, 'categoryId', m.category_id,
    'caption', m.caption, 'altText', m.alt_text,
    'paths', jsonb_build_object('w480', m.id::text || '/w480.webp', 'w1080', m.id::text || '/w1080.webp',
                                'w1920', m.id::text || '/w1920.webp')))
$$;
revoke all on function public.internal_public_media_json(public.portfolio_media) from public, anon, authenticated, service_role;

create or replace function public.public_get_profile(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  pp public.photographer_public%rowtype;
  v_new_slug text;
  v_cover jsonb;
  v_avatar jsonb;
begin
  select * into p from public.profiles where slug = p_slug and status = 'active';
  if not found then
    -- BF-12: slug cũ còn trong 90 ngày → chuyển hướng
    select pr.slug into v_new_slug
      from public.slug_history h join public.profiles pr on pr.id = h.owner_id
     where h.old_slug = p_slug and h.released_at > now() - interval '90 days' and pr.status = 'active';
    if v_new_slug is not null then
      return jsonb_build_object('ok', true, 'redirectTo', v_new_slug);
    end if;
    return public.rpc_error('NOT_FOUND');
  end if;

  select * into pp from public.photographer_public where owner_id = p.id;
  select public.internal_public_media_json(m) into v_cover from public.portfolio_media m
   where m.id = pp.cover_media_id and m.owner_id = p.id and m.kind = 'sample' and m.status = 'approved'
     and not m.hidden_by_owner and not m.hidden_by_operator;
  select public.internal_public_media_json(m) into v_avatar from public.portfolio_media m
   where m.id = pp.avatar_media_id and m.owner_id = p.id and m.kind = 'avatar' and m.status = 'approved'
     and not m.hidden_by_owner and not m.hidden_by_operator;

  return jsonb_build_object(
    'ok', true,
    'profile', jsonb_build_object(
      'slug', p.slug, 'displayName', p.display_name, 'bio', p.bio, 'avatarUrl', p.avatar_url,
      'timezone', p.timezone, 'cancelPolicy', p.cancel_policy,
      'acceptsDeposit', p.bank_account_no is not null)
    -- thêm (bước C): khoá mới, bỏ khoá null
    || jsonb_strip_nulls(jsonb_build_object(
      'tagline', pp.tagline, 'yearsExperience', pp.years_experience,
      'verified', pp.verified_at is not null,
      'cover', v_cover, 'avatar', v_avatar,
      'styles', (select coalesce(jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name) order by t.sort_order), '[]'::jsonb)
                   from public.style_tags t where t.slug = any (pp.style_slugs) and t.active),
      'regions', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'slug', g.slug, 'name', g.name, 'isPrimary', r.is_primary)
                                            order by r.is_primary desc, g.sort_order), '[]'::jsonb)
                    from public.photographer_regions r join public.regions g on g.id = r.region_id
                   where r.owner_id = p.id and g.active),
      'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name) order by c.sort_order), '[]'::jsonb)
                       from public.photographer_categories pc join public.shoot_categories c on c.id = pc.category_id
                      where pc.owner_id = p.id and c.active),
      'sampleCount', (select count(*) from public.portfolio_media m
                       where m.owner_id = p.id and m.kind = 'sample' and m.status = 'approved'
                         and not m.hidden_by_owner and not m.hidden_by_operator))),
    'portfolio', coalesce((
      select jsonb_agg(public.internal_public_media_json(x) order by x.sort_order, x.created_at, x.id)
        from (select * from public.portfolio_media m
               where m.owner_id = p.id and m.kind = 'sample' and m.status = 'approved'
                 and not m.hidden_by_owner and not m.hidden_by_operator
               order by m.sort_order, m.created_at, m.id limit 12) x), '[]'::jsonb),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', k.id, 'name', k.name, 'description', k.description, 'priceVnd', k.price_vnd,
               'durationMin', k.duration_min, 'depositPercent', k.deposit_percent,
               'depositVnd', public.compute_deposit_vnd(k.price_vnd, k.deposit_percent),
               'includes', jsonb_strip_nulls(jsonb_build_object(
                 'photoCount', k.photo_count, 'locationCount', k.location_count,
                 'deliveryDays', k.delivery_days, 'categoryId', k.category_id,
                 'extras', case when cardinality(k.extras) > 0 then to_jsonb(k.extras) end)))
             order by k.sort_order, k.created_at)
        from public.packages k where k.owner_id = p.id and k.active), '[]'::jsonb));
end $$;

-- K2a: ảnh mẫu đã duyệt, lọc thể loại, ≤ 24/trang. p_cursor = vị trí bắt đầu (opaque, trả ở nextCursor).
create function public.public_get_media(p_slug text, p_category_id smallint default null, p_cursor integer default 0,
                                        p_limit integer default 24) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid;
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 24);
  v_offset integer := greatest(coalesce(p_cursor, 0), 0);
  v_items jsonb;
begin
  select id into v_owner from public.profiles where slug = p_slug and status = 'active';
  if v_owner is null then return public.rpc_error('NOT_FOUND'); end if;
  select coalesce(jsonb_agg(public.internal_public_media_json(x) order by x.sort_order, x.created_at, x.id), '[]'::jsonb)
    into v_items
    from (select * from public.portfolio_media m
           where m.owner_id = v_owner and m.kind = 'sample' and m.status = 'approved'
             and not m.hidden_by_owner and not m.hidden_by_operator
             and (p_category_id is null or m.category_id = p_category_id)
           order by m.sort_order, m.created_at, m.id limit v_limit offset v_offset) x;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then v_offset + v_limit end);
end $$;

revoke all on function public.public_get_media(text, smallint, integer, integer) from public, anon, authenticated;
grant execute on function public.public_get_media(text, smallint, integer, integer) to service_role;
