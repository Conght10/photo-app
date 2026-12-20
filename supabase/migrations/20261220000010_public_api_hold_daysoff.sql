-- P6c backend (docs/28 §4.6, P28-33, BR-80..82): RPC công khai (service_role) trả đủ dữ liệu cho web /api/public/profile|slots.
--  - public_get_profile: profile.holdHours, profile.minNoticeHours (số, đơn vị giờ).
--  - public_get_busy: holdHours (số giờ) + daysOff (mảng 'YYYY-MM-DD' theo múi giờ thợ, trong [from, to)), tách khỏi busy.
--  - public_get_booking: trạng thái hiệu lực coi lịch chờ duyệt quá hạn là expired ngay (BR-81), giống customer_get_booking.
-- Chỉ THÊM khoá; create or replace giữ nguyên quyền execute (service_role). Không thêm dữ liệu nhạy cảm.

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
      'acceptsDeposit', p.bank_account_no is not null,
      'holdHours', p.hold_hours, 'minNoticeHours', p.min_notice_hours)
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
               'requiresApproval', k.requires_approval and public.compute_deposit_vnd(k.price_vnd, k.deposit_percent) > 0,
               'includes', jsonb_strip_nulls(jsonb_build_object(
                 'photoCount', k.photo_count, 'locationCount', k.location_count,
                 'deliveryDays', k.delivery_days, 'categoryId', k.category_id,
                 'extras', case when cardinality(k.extras) > 0 then to_jsonb(k.extras) end)))
             order by k.sort_order, k.created_at)
        from public.packages k where k.owner_id = p.id and k.active), '[]'::jsonb));
end $$;

create or replace function public.public_get_busy(p_slug text, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
begin
  if p_to <= p_from or p_to - p_from > interval '32 days' then
    return public.rpc_error('VALIDATION');
  end if;
  select * into p from public.profiles where slug = p_slug and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'timeZone', p.timezone, 'bufferMin', p.buffer_min, 'minNoticeHours', p.min_notice_hours,
    'rules', coalesce((select jsonb_agg(jsonb_build_object(
        'weekday', r.weekday, 'startTime', to_char(r.start_time, 'HH24:MI'), 'endTime', to_char(r.end_time, 'HH24:MI')))
      from public.availability_rules r where r.owner_id = p.id), '[]'::jsonb),
    'timeOff', coalesce((select jsonb_agg(jsonb_build_object('startsAt', t.starts_at, 'endsAt', t.ends_at))
      from public.time_off t
     where t.owner_id = p.id and t.ends_at > p_from and t.starts_at < p_to), '[]'::jsonb),
    -- chỉ trả khoảng thời gian bận, không trả thông tin khách
    'busy', coalesce((select jsonb_agg(jsonb_build_object('startsAt', b.starts_at, 'endsAt', b.ends_at))
      from public.bookings b
     where b.owner_id = p.id and b.deleted_at is null and public.is_occupying(b.status)
       and not (b.status = 'awaiting_deposit' and public.is_public_source(b.source) and b.hold_expires_at <= now())
       and not (b.status = 'pending_confirmation' and b.approval_expires_at <= now())  -- BR-81
       and b.ends_at > p_from - interval '1 hour' and b.starts_at < p_to + interval '1 hour'), '[]'::jsonb),
    -- P6c: hold giữ chỗ (giờ) và ngày nghỉ theo múi giờ thợ, tách khỏi busy (ngày kín khách KHÔNG nằm ở đây).
    -- Ngày nghỉ = không có khung giờ làm việc, hoặc mọi khung của ngày nằm trọn trong một khoảng nghỉ (time_off).
    'holdHours', p.hold_hours,
    'daysOff', coalesce((
      select jsonb_agg(to_char(d, 'YYYY-MM-DD') order by d)
        from generate_series((p_from at time zone p.timezone)::date::timestamp,
                             ((p_to - interval '1 microsecond') at time zone p.timezone)::date::timestamp,
                             interval '1 day') g(d)
       where not exists (
         select 1 from public.availability_rules a
          where a.owner_id = p.id and a.weekday = extract(dow from g.d)::int
            and not exists (
              select 1 from public.time_off t
               where t.owner_id = p.id
                 and t.starts_at <= (g.d + a.start_time) at time zone p.timezone
                 and t.ends_at >= (g.d + a.end_time) at time zone p.timezone))), '[]'::jsonb));
end $$;

create or replace function public.public_get_booking(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
  p public.profiles%rowtype;
  v_status text;
  v_summary_only boolean;
  v_res jsonb;
begin
  select * into b from public.bookings where public_token = p_token and deleted_at is null;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into p from public.profiles where id = b.owner_id and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  v_status := public.internal_effective_status(b.status, b.source, b.hold_expires_at, b.approval_expires_at);
  v_summary_only := now() > b.ends_at + interval '30 days';

  if v_summary_only then
    return jsonb_build_object('ok', true, 'booking', jsonb_build_object(
      'status', v_status, 'packageName', b.package_name, 'startsAt', b.starts_at,
      'photographer', jsonb_build_object('displayName', p.display_name)));
  end if;

  v_res := jsonb_build_object('ok', true, 'booking', jsonb_build_object(
    'status', v_status,
    'holdExpiresAt', b.hold_expires_at,
    'clientClaimedPaid', b.client_claimed_paid_at is not null,
    'packageName', b.package_name,
    'startsAt', b.starts_at, 'endsAt', b.ends_at, 'location', b.location,
    'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd, 'depositCode', b.deposit_code,
    'photographer', jsonb_build_object(
      'displayName', p.display_name, 'phone', p.phone, 'cancelPolicy', p.cancel_policy),
    'payment', case
      when v_status = 'awaiting_deposit' and b.deposit_vnd > 0 and p.bank_account_no is not null then
        jsonb_build_object('bankBin', p.bank_bin, 'accountNo', p.bank_account_no, 'accountName', p.bank_account_name)
      end));
  -- BR-14/BR-80: lịch đang chờ duyệt (có hạn duyệt) chưa có mã chuyển cọc.
  if b.status = 'pending_confirmation' and b.approval_expires_at is not null then
    v_res := jsonb_set(v_res, '{booking}', (v_res -> 'booking') - 'depositCode');
  end if;
  return v_res;
end $$;
