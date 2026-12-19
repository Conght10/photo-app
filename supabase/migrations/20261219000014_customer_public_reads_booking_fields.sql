-- P4 backend gaps khi nối app khách (docs/28 §5.3, §12.1/§12.2). Chỉ THÊM: hai RPC đọc cho app (khách đã đăng nhập, kể cả
-- ẩn danh) thay cho việc app gọi API web; mở rộng khoá của customer_list_bookings / customer_get_booking (cùng chữ ký).
--  - customer_get_photographer_page(p_slug): bọc public_get_profile (cùng độ lộ ra như trang web: không SĐT/email/ngân hàng,
--    chỉ ảnh đã duyệt, chỉ thợ active) + holdHours, minNoticeHours.
--  - customer_get_slots_data(p_slug, p_from, p_to): bọc public_get_busy + daysOff (ngày nghỉ, tách khỏi busy) + độ dài gói;
--    app tính giờ trống bằng shared/slots.ts (một nguồn với web).
-- Rate limit theo uid (system_rate_limit, 120/phút/RPC — cùng mức trang thợ ở §4.6); IP không có trong RPC nên phần theo IP
-- vẫn là của route web. anon bị từ chối (chỉ authenticated).
-- Không thêm cột zalo cho thợ và không thêm mã lịch riêng: docs/28 không định nghĩa (xem báo cáo).

create function public.customer_get_photographer_page(p_slug text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  r jsonb;
  p public.profiles%rowtype;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if p_slug is null or char_length(p_slug) > 60 then
    return public.rpc_error('VALIDATION');
  end if;
  if not public.system_rate_limit('cpage:' || v_uid::text, 120, 60) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 60);
  end if;
  r := public.public_get_profile(p_slug);
  if r ? 'redirectTo' or (r ->> 'ok')::boolean is not true then
    return r;
  end if;
  select * into p from public.profiles where slug = p_slug and status = 'active';
  return jsonb_set(r, '{profile}', (r -> 'profile')
    || jsonb_build_object('holdHours', p.hold_hours, 'minNoticeHours', p.min_notice_hours));
end $$;

create function public.customer_get_slots_data(p_slug text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles%rowtype;
  v_today date;
  r jsonb;
begin
  if v_uid is null then
    return public.rpc_error('ACCOUNT_REQUIRED');
  end if;
  if p_slug is null or char_length(p_slug) > 60 or p_from is null or p_to is null
     or p_to < p_from or p_to - p_from > 30 then
    return public.rpc_error('VALIDATION');
  end if;
  if not public.system_rate_limit('cslots:' || v_uid::text, 120, 60) then
    return public.rpc_error('RATE_LIMITED') || jsonb_build_object('retryAfterSec', 60);
  end if;
  select * into p from public.profiles where slug = p_slug and status = 'active';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_today := (now() at time zone p.timezone)::date;
  if p_from < v_today - 1 or p_to > v_today + 181 then
    return public.rpc_error('VALIDATION');
  end if;

  r := public.public_get_busy(p_slug, (p_from::timestamp) at time zone p.timezone,
                              ((p_to + 1)::timestamp) at time zone p.timezone);
  if (r ->> 'ok')::boolean is not true then
    return r;
  end if;
  return r || jsonb_build_object(
    'serverNow', now(),
    'holdHours', p.hold_hours,
    -- Ngày nghỉ = không có khung giờ làm việc, hoặc mọi khung của ngày nằm trọn trong một khoảng nghỉ (time_off).
    -- Ngày kín khách (busy) KHÔNG nằm ở đây.
    'daysOff', coalesce((
      select jsonb_agg(to_char(d, 'YYYY-MM-DD') order by d)
        from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g(d)
       where not exists (
         select 1 from public.availability_rules a
          where a.owner_id = p.id and a.weekday = extract(dow from g.d)::int
            and not exists (
              select 1 from public.time_off t
               where t.owner_id = p.id
                 and t.starts_at <= (g.d + a.start_time) at time zone p.timezone
                 and t.ends_at >= (g.d + a.end_time) at time zone p.timezone))), '[]'::jsonb),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'durationMin', k.duration_min)
                                           order by k.sort_order, k.created_at)
                            from public.packages k where k.owner_id = p.id and k.active), '[]'::jsonb));
end $$;

-- ============================================================ customer_list_bookings / customer_get_booking: thêm khoá
-- list: claimedPaidAt, holdExpiresAt (chỉ khi hiệu lực awaiting_deposit); chi tiết: claimedPaidAt; history 'rescheduled':
-- fromStartsAt/toStartsAt. Quyền sở hữu giữ nguyên (customer_id = uid).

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
             -- TODO(F): canReview/reviewed đọc từ review_eligible + reviews khi có bước F
             'canReview', false, 'reviewed', false) as item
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


revoke all on function
  public.customer_get_photographer_page(text), public.customer_get_slots_data(text, date, date)
from public, anon, authenticated;
grant execute on function
  public.customer_get_photographer_page(text), public.customer_get_slots_data(text, date, date)
to authenticated;
