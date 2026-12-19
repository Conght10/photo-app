-- Bước F — phần 3/3: sửa TODO(F) của P4 (customer_list_bookings.canReview/reviewed, customer_get_booking.review) +
-- job nhắc đánh giá / đối chiếu điểm / quét rủi ro (docs/28 §5.3, §5.6, §7.1; P28-20..P28-22, P28-52).
-- create or replace cùng chữ ký, thân hàm giữ nguyên bản 20261219000014 ngoài các dòng nêu trên.

create or replace function public.customer_list_bookings(
  p_scope text, p_cursor jsonb default null, p_limit integer default 20
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  v_cur_at timestamptz;
  v_cur_id uuid;
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if p_scope not in ('upcoming', 'past') or p_limit is null or p_limit < 1 or p_limit > 20 then
    return public.rpc_error('VALIDATION');
  end if;
  if p_cursor is not null then
    begin
      v_cur_at := (p_cursor ->> 'startsAt')::timestamptz;
      v_cur_id := (p_cursor ->> 'id')::uuid;
    exception when others then
      return public.rpc_error('VALIDATION');
    end;
  end if;

  with page as (
    select b.id, b.starts_at,
           row_number() over (order by case when p_scope = 'upcoming' then b.starts_at end asc,
                                       case when p_scope = 'past' then b.starts_at end desc, b.id) as rn,
           jsonb_build_object(
             'bookingId', b.id,
             'status', public.internal_effective_status(b.status, b.source, b.hold_expires_at),
             'packageName', b.package_name, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
             'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name,
                                                'avatar', p.avatar_url),
             'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd,
             'clientClaimedPaid', b.client_claimed_paid_at is not null,
             'claimedPaidAt', b.client_claimed_paid_at,
             'holdExpiresAt', case when public.internal_effective_status(b.status, b.source, b.hold_expires_at) = 'awaiting_deposit'
                                   then b.hold_expires_at end,
             'canReview', coalesce((public.review_eligible(b.id, v_uid) ->> 'eligible')::boolean, false),
             'reviewed', exists (select 1 from public.reviews rv where rv.booking_id = b.id)) as item
      from public.bookings b
      join public.profiles p on p.id = b.owner_id
     where b.customer_id = v_uid and b.deleted_at is null
       and (((public.is_occupying(public.internal_effective_status(b.status, b.source, b.hold_expires_at))
              and b.ends_at >= now()) or b.starts_at >= now()) = (p_scope = 'upcoming'))
       and (p_cursor is null
            or (p_scope = 'upcoming' and (b.starts_at, b.id) > (v_cur_at, v_cur_id))
            or (p_scope = 'past' and (b.starts_at, b.id) < (v_cur_at, v_cur_id)))
     order by case when p_scope = 'upcoming' then b.starts_at end asc,
              case when p_scope = 'past' then b.starts_at end desc, b.id
     limit p_limit + 1
  )
  select coalesce(jsonb_agg(item order by rn) filter (where rn <= p_limit), '[]'::jsonb),
         (select jsonb_build_object('startsAt', x.starts_at, 'id', x.id) from page x
           where x.rn = p_limit and (select count(*) from page) > p_limit)
    into v_items, v_next
    from page;
  return jsonb_build_object('ok', true, 'items', v_items, 'nextCursor', v_next);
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
    'review', (select jsonb_build_object('rating', rv.rating, 'body', rv.body, 'status', rv.status,
                                         'editableUntil', rv.edit_deadline, 'ownerReply', rv.owner_reply)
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



-- ============================================================ system_enqueue_review_prompts (§7.1): cron hằng giờ
-- Lần 1: 10:00 VN ngày kế tiếp sau `completed`; lần 2: 7 ngày sau lần 1; tối đa 2, không quá 30 ngày; chỉ khi còn đánh giá được.
create function public.system_enqueue_review_prompts() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  v_t1 timestamptz;
  v_t2 timestamptz;
  n integer := 0;
  v_rows integer;
begin
  for r in
    select b.id, b.customer_id, coalesce(b.completed_at, b.ends_at) as done_at
      from public.bookings b
     where b.source = 'app' and b.status = 'completed' and b.customer_id is not null and b.deleted_at is null
       and coalesce(b.completed_at, b.ends_at) > now() - interval '30 days'
       and not exists (select 1 from public.reviews rv where rv.booking_id = b.id)
  loop
    v_t1 := (date_trunc('day', r.done_at at time zone 'Asia/Ho_Chi_Minh') + interval '1 day 10 hours') at time zone 'Asia/Ho_Chi_Minh';
    v_t2 := v_t1 + interval '7 days';
    continue when now() < v_t1;
    continue when not coalesce((public.review_eligible(r.id, r.customer_id) ->> 'eligible')::boolean, false);
    if now() < v_t2 then
      insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
      values (r.customer_id, 'customer', 'review_prompt', 'review_prompt:' || r.id::text || ':1', jsonb_build_object('bookingId', r.id))
      on conflict (dedupe_key) do nothing;
    else
      insert into public.notifications_outbox (user_id, audience, kind, dedupe_key, payload)
      values (r.customer_id, 'customer', 'review_prompt', 'review_prompt:' || r.id::text || ':2', jsonb_build_object('bookingId', r.id))
      on conflict (dedupe_key) do nothing;
    end if;
    get diagnostics v_rows = row_count;
    n := n + v_rows;
  end loop;
  return n;
end $$;

-- ============================================================ system_recompute_ratings: đối chiếu rating_* (BR-67)
create function public.system_recompute_ratings() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  with agg as (
    select pp.owner_id, count(r.*) filter (where r.status = 'published' and r.counts_in_score)::integer as c,
           coalesce(sum(r.rating) filter (where r.status = 'published' and r.counts_in_score), 0)::integer as s
      from public.photographer_public pp left join public.reviews r on r.owner_id = pp.owner_id
     group by pp.owner_id
  ), fixed as (
    update public.photographer_public pp set rating_count = agg.c, rating_sum = agg.s
      from agg where agg.owner_id = pp.owner_id and (pp.rating_count, pp.rating_sum) is distinct from (agg.c, agg.s)
    returning 1
  )
  select count(*)::integer into n from fixed;
  return n;
end $$;

-- ============================================================ system_scan_review_risk: held hồi tố (BR-70, R8)
-- (a) cụm >= 10 đánh giá từ tài khoản < 7 ngày cho cùng thợ trong 1 giờ; (b) nhiều tài khoản cùng device_hash đánh giá cùng thợ.
create function public.system_scan_review_risk() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer := 0;
  v_rows integer;
  r record;
begin
  for r in
    select rv.owner_id from public.reviews rv join public.customer_profiles c on c.id = rv.customer_id
     where rv.status = 'published' and rv.created_at > now() - interval '1 hour' and c.created_at > now() - interval '7 days'
     group by rv.owner_id having count(*) >= 10
  loop
    update public.reviews rv set status = 'held', hold_reason_codes = (select array_agg(distinct x) from unnest(rv.hold_reason_codes || array['CLUSTER']) x)
      from public.customer_profiles c
     where c.id = rv.customer_id and rv.owner_id = r.owner_id and rv.status = 'published'
       and rv.created_at > now() - interval '1 hour' and c.created_at > now() - interval '7 days';
    get diagnostics v_rows = row_count;
    n := n + v_rows;
    insert into public.audit_log (actor, subject_owner_id, action, data)
    values ('system', r.owner_id, 'review_held_cluster', jsonb_build_object('count', v_rows));
  end loop;
  for r in
    select rv.owner_id, c.device_hash from public.reviews rv join public.customer_profiles c on c.id = rv.customer_id
     where c.device_hash is not null and rv.status in ('published', 'held')
     group by rv.owner_id, c.device_hash having count(distinct c.id) >= 2
  loop
    update public.reviews rv set status = 'held', hold_reason_codes = (select array_agg(distinct x) from unnest(rv.hold_reason_codes || array['SAME_DEVICE']) x)
      from public.customer_profiles c
     where c.id = rv.customer_id and rv.owner_id = r.owner_id and c.device_hash = r.device_hash and rv.status = 'published';
    get diagnostics v_rows = row_count;
    n := n + v_rows;
    if v_rows > 0 then
      insert into public.audit_log (actor, subject_owner_id, action, data)
      values ('system', r.owner_id, 'review_held_same_device', jsonb_build_object('count', v_rows));
    end if;
  end loop;
  return n;
end $$;

revoke all on function
  public.system_enqueue_review_prompts(), public.system_recompute_ratings(), public.system_scan_review_risk()
from public, anon, authenticated;
grant execute on function
  public.system_enqueue_review_prompts(), public.system_recompute_ratings(), public.system_scan_review_risk()
to service_role;

select cron.schedule('shotbook-review-prompts', '5 * * * *', $$select public.system_enqueue_review_prompts()$$);
select cron.schedule('shotbook-review-risk', '35 * * * *', $$select public.system_scan_review_risk()$$);
select cron.schedule('shotbook-recompute-ratings', '40 20 * * *', $$select public.system_recompute_ratings()$$);
