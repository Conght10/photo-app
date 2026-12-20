-- P6c backend (docs/28 §5, BR-80..82): lịch chờ duyệt quá hạn không còn hiển thị/chiếm giờ chờ cron (<= 1 phút).
-- Dùng chung một logic hết hạn: system_expire_holds (cron) cho owner_*; internal_effective_status 4 tham số cho phép đọc của khách.
-- create or replace giữ nguyên quyền execute đã grant. Không sửa migration cũ.

create function public.internal_effective_status(p_status text, p_source text, p_hold timestamptz, p_approval timestamptz)
returns text
language sql stable set search_path = public, pg_temp as $$
  select case when p_status = 'pending_confirmation' and p_approval is not null and p_approval <= now()
              then 'expired'
              else public.internal_effective_status(p_status, p_source, p_hold) end
$$;
revoke all on function public.internal_effective_status(text, text, timestamptz, timestamptz)
  from public, anon, authenticated, service_role;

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
             'status', public.internal_effective_status(b.status, b.source, b.hold_expires_at, b.approval_expires_at),
             'packageName', b.package_name, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
             'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name,
                                                'avatar', p.avatar_url),
             'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd,
             'clientClaimedPaid', b.client_claimed_paid_at is not null,
             'claimedPaidAt', b.client_claimed_paid_at,
             'holdExpiresAt', case when public.internal_effective_status(b.status, b.source, b.hold_expires_at, b.approval_expires_at) = 'awaiting_deposit'
                                   then b.hold_expires_at end,
             'canReview', coalesce((public.review_eligible(b.id, v_uid) ->> 'eligible')::boolean, false),
             'reviewed', exists (select 1 from public.reviews rv where rv.booking_id = b.id)) as item
      from public.bookings b
      join public.profiles p on p.id = b.owner_id
     where b.customer_id = v_uid and b.deleted_at is null
       and (((public.is_occupying(public.internal_effective_status(b.status, b.source, b.hold_expires_at, b.approval_expires_at))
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

  v_status := public.internal_effective_status(b.status, b.source, b.hold_expires_at, b.approval_expires_at);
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

create or replace function public.owner_reschedule_booking(p_booking_id uuid, p_new_starts_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
  v_new_ends timestamptz;
begin
  -- BR-81: lịch chờ duyệt/giữ chỗ quá hạn không chiếm giờ; hết hạn cùng logic với cron trước khi kiểm trùng.
  perform public.system_expire_holds(auth.uid());
  select * into b from public.bookings
   where id = p_booking_id and owner_id = auth.uid() and deleted_at is null for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if not public.is_occupying(b.status) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_new_starts_at is null or p_new_starts_at > now() + interval '180 days' then
    return public.rpc_error('VALIDATION');
  end if;
  v_new_ends := p_new_starts_at + (b.ends_at - b.starts_at);

  begin
    update public.bookings set starts_at = p_new_starts_at, ends_at = v_new_ends where id = b.id;
  exception when exclusion_violation then
    return public.rpc_error('SLOT_TAKEN');
  end;
  insert into public.booking_events (booking_id, owner_id, actor, event, data)
  values (b.id, b.owner_id, 'owner', 'rescheduled',
          jsonb_build_object('from', b.starts_at, 'to', p_new_starts_at));
  if b.customer_id is not null then
    perform public.internal_enqueue_customer_notification(b.customer_id, 'booking_rescheduled',
      'booking_rescheduled:' || b.id || ':' || extract(epoch from p_new_starts_at)::bigint,
      jsonb_build_object('bookingId', b.id, 'startsAt', p_new_starts_at));
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.owner_create_manual_booking(
  p_client_id uuid, p_client jsonb, p_package_id uuid, p_custom jsonb,
  p_starts_at timestamptz, p_paid_deposit_vnd bigint default 0,
  p_location text default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_client public.clients%rowtype;
  v_pkg public.packages%rowtype;
  v_name text;
  v_total bigint;
  v_deposit bigint;
  v_duration integer;
  v_status text;
  b public.bookings%rowtype;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_starts_at is null or coalesce(p_paid_deposit_vnd, 0) < 0 then
    return public.rpc_error('VALIDATION');
  end if;

  if p_package_id is not null then
    select * into v_pkg from public.packages where id = p_package_id and owner_id = v_uid;
    if not found then
      return public.rpc_error('NOT_FOUND');
    end if;
    v_name := v_pkg.name;
    v_total := v_pkg.price_vnd;
    v_duration := v_pkg.duration_min;
    v_deposit := public.compute_deposit_vnd(v_total, v_pkg.deposit_percent);
  else
    v_name := btrim(p_custom ->> 'name');
    v_total := (p_custom ->> 'priceVnd')::bigint;
    v_duration := (p_custom ->> 'durationMin')::integer;
    v_deposit := coalesce((p_custom ->> 'depositVnd')::bigint, 0);
    if v_name is null or v_name = '' or v_total is null or v_total < 0
       or v_duration is null or v_duration not between 15 and 960 or v_deposit < 0 then
      return public.rpc_error('VALIDATION');
    end if;
  end if;
  if coalesce(p_paid_deposit_vnd, 0) > 0 then
    v_deposit := p_paid_deposit_vnd;
  end if;
  if v_deposit > v_total then
    return public.rpc_error('VALIDATION');
  end if;
  -- BR-81: lịch chờ duyệt/giữ chỗ quá hạn không chiếm giờ; hết hạn cùng logic với cron trước khi kiểm trùng.
  perform public.system_expire_holds(v_uid);
  v_status := case when coalesce(p_paid_deposit_vnd, 0) > 0 or v_deposit = 0 then 'confirmed'
                   else 'awaiting_deposit' end;

  begin
    if p_client_id is not null then
      select * into v_client from public.clients
       where id = p_client_id and owner_id = v_uid and deleted_at is null;
      if not found then
        return public.rpc_error('NOT_FOUND');
      end if;
    else
      insert into public.clients (owner_id, name, phone, zalo, email)
      values (v_uid, btrim(p_client ->> 'name'), p_client ->> 'phone',
              nullif(btrim(p_client ->> 'zalo'), ''), nullif(btrim(p_client ->> 'email'), ''))
      on conflict (owner_id, phone) do nothing;
      select * into v_client from public.clients where owner_id = v_uid and phone = p_client ->> 'phone';
      if not found then
        return public.rpc_error('VALIDATION');
      end if;
    end if;

    insert into public.bookings (
      owner_id, client_id, client_name, client_phone, package_id, package_name, total_vnd, deposit_vnd,
      starts_at, ends_at, location, note, status, source)
    values (
      v_uid, v_client.id, v_client.name, v_client.phone, v_pkg.id, v_name, v_total, v_deposit,
      p_starts_at, p_starts_at + make_interval(mins => v_duration),
      nullif(btrim(p_location), ''), nullif(btrim(p_note), ''), v_status, 'manual')
    returning * into b;

    if coalesce(p_paid_deposit_vnd, 0) > 0 then
      insert into public.payments (booking_id, owner_id, kind, amount_vnd)
      values (b.id, v_uid, 'deposit', p_paid_deposit_vnd);
    end if;
    insert into public.booking_events (booking_id, owner_id, actor, event, to_status)
    values (b.id, v_uid, 'owner', 'created', v_status);
  exception
    when exclusion_violation then return public.rpc_error('SLOT_TAKEN');
    when check_violation or not_null_violation or invalid_text_representation then
      return public.rpc_error('VALIDATION');
  end;

  return jsonb_build_object('ok', true, 'bookingId', b.id, 'publicToken', b.public_token, 'status', v_status);
end $$;
