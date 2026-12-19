-- P5 leftover 2: public_get_profile trả thêm khoá `rating` (docs/28 §2.6, §2.11): `count` luôn có, `avg` chỉ khi rating_count >= 3
-- (RATING_MIN_COUNT, BR-67). Chỉ THÊM khoá (create or replace cùng chữ ký, grant giữ nguyên); customer_get_photographer_page bọc hàm này nên có theo.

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
      'rating', jsonb_strip_nulls(jsonb_build_object('count', pp.rating_count,
                  'avg', case when pp.rating_count >= 3 then round(pp.rating_sum::numeric / pp.rating_count, 1) end)),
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
