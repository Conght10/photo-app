-- P5 follow-ups (docs/28 §4.2, §5.3, §5.5, §12.1). Chỉ THÊM khoá/hàm, cùng chữ ký:
--  1. public_get_reviews: mỗi mục có `id` (uuid mờ, cần cho customer_report target_type=review).
--  2. customer_get_reviews: bọc public_get_reviews cho authenticated (rate limit theo uid).
--  3. customer_get_booking: booking.canReview (review_eligible) + review.canEdit.
--  4. customer_list_saved: thêm categoryNames (tên tiếng Việt, song song với categories là slug).
-- create or replace giữ nguyên grant đã có.

create or replace function public.public_get_reviews(p_slug text, p_cursor integer default 0, p_limit integer default 10) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid;
  pp public.photographer_public%rowtype;
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 10);
  v_offset integer := greatest(coalesce(p_cursor, 0), 0);
  v_items jsonb;
  v_dist jsonb;
begin
  select id into v_owner from public.profiles where slug = p_slug and status = 'active';
  if v_owner is null then return public.rpc_error('NOT_FOUND'); end if;
  select * into pp from public.photographer_public where owner_id = v_owner;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', x.id, 'rating', x.rating, 'body', x.body, 'authorDisplay', x.author_display, 'shootMonth', x.shoot_month,
           'ownerReply', x.owner_reply, 'editedAt', x.edited_at)) order by x.created_at desc, x.id), '[]'::jsonb)
    into v_items
    from (select r.id, r.rating, r.body, r.author_display, r.owner_reply, r.edited_at, r.created_at,
                 to_char(b.starts_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as shoot_month
            from public.reviews r join public.bookings b on b.id = r.booking_id
           where r.owner_id = v_owner and r.status = 'published'
           order by r.created_at desc, r.id limit v_limit offset v_offset) x;
  if v_offset = 0 and pp.rating_count >= 5 then
    select jsonb_object_agg(g::text, coalesce(c.n, 0)) into v_dist from generate_series(1, 5) g
      left join (select rating, count(*) n from public.reviews
                  where owner_id = v_owner and status = 'published' and counts_in_score group by rating) c on c.rating = g;
  end if;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then v_offset + v_limit end,
    'summary', case when v_offset = 0 then jsonb_strip_nulls(jsonb_build_object(
        'count', pp.rating_count,
        'avg', case when pp.rating_count >= 3 then round(pp.rating_sum::numeric / pp.rating_count, 1) end,
        'distribution', v_dist)) end);
end $$;


-- Bọc public_get_reviews cho app (authenticated); cùng đầu ra, rate limit theo uid như customer_get_photographer_page.
create function public.customer_get_reviews(p_slug text, p_cursor integer default 0, p_limit integer default 10) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if p_slug is null or char_length(p_slug) > 60 then
    return public.rpc_error('VALIDATION');
  end if;
  if not public.system_rate_limit('creviews:' || v_uid::text, 120, 60) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 60);
  end if;
  return public.public_get_reviews(p_slug, p_cursor, p_limit);
end $$;

revoke all on function public.customer_get_reviews(text, integer, integer) from public, anon;
grant execute on function public.customer_get_reviews(text, integer, integer) to authenticated;

create or replace function public.customer_list_saved(p_cursor jsonb default null, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_at timestamptz;
  v_owner uuid;
  v_rows jsonb;
  v_n integer;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if p_cursor is not null then
    begin
      v_at := (p_cursor ->> 'at')::timestamptz;
      v_owner := (p_cursor ->> 'o')::uuid;
    exception when others then
      return public.rpc_error('VALIDATION');
    end;
  end if;
  with page as (
    select s.created_at as saved_at, p.slug, p.display_name, pp.*
      from public.saved_photographers s
      join public.profiles p on p.id = s.owner_id and p.status = 'active'
      join public.photographer_public pp on pp.owner_id = p.id
     where s.customer_id = v_uid and (v_at is null or (s.created_at, s.owner_id) < (v_at, v_owner))
     order by s.created_at desc, s.owner_id desc
     limit v_limit + 1
  )
  select count(*), coalesce(jsonb_agg(x.item order by x.saved_at desc, x.owner_id desc) filter (where x.rn <= v_limit), '[]'::jsonb)
    into v_n, v_rows
    from (select pg.saved_at, pg.owner_id, row_number() over (order by pg.saved_at desc, pg.owner_id desc) rn,
                 jsonb_strip_nulls(jsonb_build_object(
                   'slug', pg.slug, 'displayName', pg.display_name, 'tagline', pg.tagline,
                   'avatar', case when pg.avatar_media_id is not null then jsonb_build_object('mediaId', pg.avatar_media_id) end,
                   'cover', (select jsonb_build_object('mediaId', m.id, 'blurhash', m.blurhash, 'width', m.width, 'height', m.height)
                               from public.portfolio_media m
                              where m.id = pg.cover_media_id and m.status = 'approved' and not m.hidden_by_owner and not m.hidden_by_operator),
                   'regions', (select coalesce(jsonb_agg(g.name order by r.is_primary desc, g.sort_order), '[]'::jsonb)
                                 from public.photographer_regions r join public.regions g on g.id = r.region_id
                                where r.owner_id = pg.owner_id and g.active),
                   'categories', (select coalesce(jsonb_agg(c.slug order by c.sort_order), '[]'::jsonb)
                                    from public.photographer_categories pc join public.shoot_categories c on c.id = pc.category_id
                                   where pc.owner_id = pg.owner_id and c.active),
                   'categoryNames', (select coalesce(jsonb_agg(c.name order by c.sort_order), '[]'::jsonb)
                                       from public.photographer_categories pc join public.shoot_categories c on c.id = pc.category_id
                                      where pc.owner_id = pg.owner_id and c.active),
                   'styles', to_jsonb(pg.style_slugs),
                   'minPriceVnd', (select min(k.price_vnd) from public.packages k where k.owner_id = pg.owner_id and k.active),
                   'verified', pg.verified_at is not null,
                   'isListed', pg.is_listed,
                   'rating', case when pg.rating_count >= 3 then jsonb_build_object(
                       'count', pg.rating_count, 'avg', round(pg.rating_sum::numeric / pg.rating_count, 1)) end,
                   'nextFreeDate', pg.next_free_date)) as item
            from page pg) x;
  return jsonb_build_object('ok', true, 'items', v_rows, 'hasMore', v_n > v_limit,
    'nextCursor', case when v_n > v_limit then (
       select jsonb_build_object('at', y.saved_at, 'o', y.owner_id)
         from (select s.created_at as saved_at, s.owner_id
                 from public.saved_photographers s join public.profiles p on p.id = s.owner_id and p.status = 'active'
                where s.customer_id = v_uid and (v_at is null or (s.created_at, s.owner_id) < (v_at, v_owner))
                order by s.created_at desc, s.owner_id desc offset v_limit - 1 limit 1) y) end);
end $$;

create or replace function public.customer_get_booking(p_booking_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  b public.bookings%rowtype;
  p public.profiles%rowtype;
  k public.packages%rowtype;
  v_status text;
  v_last timestamptz;
  v_anchor timestamptz;
  v_x13 boolean;
  v_summary_only boolean;
  v_contact boolean;
  v_paid bigint;
  v_refund bigint;
  v_refund_summary jsonb;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  select * into b from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  select * into p from public.profiles where id = b.owner_id;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  v_status := public.internal_effective_status(b.status, b.source, b.hold_expires_at);
  select max(created_at) into v_last from public.booking_events where booking_id = b.id and to_status is not null;
  -- X13: lịch expired/cancelled/no_show mà từng claimed/confirmed vẫn cho liên hệ 30 ngày kể từ mốc muộn hơn.
  v_x13 := v_status in ('expired', 'cancelled', 'no_show')
           and (b.client_claimed_paid_at is not null or b.confirmed_at is not null);
  v_anchor := case when v_x13 then greatest(b.ends_at, coalesce(v_last, b.ends_at)) else b.ends_at end;
  v_summary_only := now() > v_anchor + interval '30 days';   -- BR-14

  if v_summary_only then
    return jsonb_build_object('ok', true, 'summaryOnly', true, 'booking', jsonb_build_object(
      'bookingId', b.id, 'status', v_status, 'packageName', b.package_name, 'startsAt', b.starts_at,
      'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name)));
  end if;

  v_contact := v_status in ('awaiting_deposit', 'pending_confirmation', 'confirmed', 'completed') or v_x13;
  select * into k from public.packages where id = b.package_id;

  select coalesce(sum(amount_vnd) filter (where kind in ('deposit', 'balance')), 0),
         coalesce(sum(amount_vnd) filter (where kind = 'refund'), 0)
    into v_paid, v_refund from public.payments where booking_id = b.id;
  if v_status = 'cancelled' and v_paid > 0 then
    v_refund_summary := jsonb_build_object(
      'kind', case when v_refund >= v_paid then 'full' when v_refund > 0 then 'partial' else 'none' end,
      'amountVnd', v_refund);
  end if;

  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'booking', jsonb_build_object(
    'bookingId', b.id, 'status', v_status, 'serverNow', now(),
    'clientClaimedPaid', b.client_claimed_paid_at is not null,
    'claimedPaidAt', b.client_claimed_paid_at,
    'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd, 'remainingVnd', b.total_vnd - b.deposit_vnd,
    'depositCode', case when v_status = 'awaiting_deposit' then b.deposit_code end,
    'canMarkShoot', (b.source = 'app' and b.status = 'confirmed' and b.confirmed_at is not null
                     and b.shoot_marked_by_customer_at is null
                     and now() >= b.ends_at + interval '7 days' and now() <= b.ends_at + interval '30 days'),
    'packageName', b.package_name, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
    'includes', case when k.id is not null then jsonb_strip_nulls(jsonb_build_object(
        'description', k.description, 'photoCount', k.photo_count, 'locationCount', k.location_count,
        'deliveryDays', k.delivery_days, 'extras', nullif(k.extras, '{}'))) end,
    'location', b.location, 'note', b.note, 'cancelPolicy', p.cancel_policy,
    'holdExpiresAt', case when v_status = 'awaiting_deposit' then b.hold_expires_at end,
    'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name,
                                       'phone', case when v_contact then p.phone end),
    'refundSummary', v_refund_summary,
    'canReview', coalesce((public.review_eligible(b.id, v_uid) ->> 'eligible')::boolean, false),
    'review', (select jsonb_build_object('rating', rv.rating, 'body', rv.body, 'status', rv.status,
                                         'editableUntil', rv.edit_deadline, 'ownerReply', rv.owner_reply,
                                         'canEdit', (now() <= rv.edit_deadline and rv.owner_reply is null and rv.status <> 'hidden'))
                 from public.reviews rv where rv.booking_id = b.id and rv.customer_id = v_uid),
    'history', coalesce((select jsonb_agg(jsonb_build_object('event', e.event, 'fromStatus', e.from_status,
                                                             'toStatus', e.to_status, 'at', e.created_at)
                                          || case when e.event = 'rescheduled' and e.data ? 'from' and e.data ? 'to'
                                                  then jsonb_build_object('fromStartsAt', e.data -> 'from', 'toStartsAt', e.data -> 'to')
                                                  else '{}'::jsonb end
                                          order by e.created_at, e.id)
                           from public.booking_events e
                          where e.booking_id = b.id
                            and e.event in ('created', 'claimed_paid', 'confirmed', 'cancelled', 'rescheduled',
                                            'expired', 'completed', 'no_show', 'awaiting_deposit',
                                            'approval_expired', 'shoot_marked')), '[]'::jsonb))));
end $$;
