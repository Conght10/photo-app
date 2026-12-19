-- Bước F — phần 2/3: RPC khách / thợ / công khai cho đã lưu + đánh giá (docs/28 §5.3, §5.4, §5.5, §7; P28-19..P28-22, P28-52, P28-55, P28-60).
-- customer_*: authenticated, mở đầu internal_require_customer(); owner_*: authenticated + hàng profiles; public_get_reviews: service_role.

-- ============================================================ đã lưu (F-K08)
create function public.customer_save_photographer(p_slug text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  v_owner uuid;
  v_new boolean;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  select id into v_owner from public.profiles where slug = p_slug and status = 'active';
  if v_owner is null then return public.rpc_error('NOT_FOUND'); end if;
  if exists (select 1 from public.saved_photographers where customer_id = v_uid and owner_id = v_owner) then
    return jsonb_build_object('ok', true, 'saved', true);                       -- idempotent
  end if;
  if (select count(*) from public.saved_photographers where customer_id = v_uid) >= 200 then
    return public.rpc_error('LIMIT_REACHED');
  end if;
  insert into public.saved_photographers (customer_id, owner_id) values (v_uid, v_owner) on conflict do nothing;
  return jsonb_build_object('ok', true, 'saved', true);
end $$;

create function public.customer_unsave_photographer(p_slug text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  delete from public.saved_photographers
   where customer_id = v_uid and owner_id = (select id from public.profiles where slug = p_slug);
  return jsonb_build_object('ok', true);
end $$;

create function public.customer_get_saved_ids() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  return jsonb_build_object('ok', true, 'slugs', coalesce((
    select jsonb_agg(p.slug order by s.created_at desc) from public.saved_photographers s
      join public.profiles p on p.id = s.owner_id and p.status = 'active' where s.customer_id = v_uid), '[]'::jsonb));
end $$;

-- Thẻ như §4.2 (+ isListed). Thợ bị khoá/xoá ẩn khỏi danh sách (không báo lý do).
create function public.customer_list_saved(p_cursor jsonb default null, p_limit integer default 20) returns jsonb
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

-- ============================================================ đánh giá (khách)
create function public.customer_get_review_context(p_booking_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  v_el jsonb;
  r public.reviews%rowtype;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if not exists (select 1 from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null) then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_el := public.review_eligible(p_booking_id, v_uid);
  select * into r from public.reviews where booking_id = p_booking_id and customer_id = v_uid;
  return jsonb_strip_nulls(jsonb_build_object('ok', true,
    'eligible', (v_el ->> 'eligible')::boolean, 'reason', v_el ->> 'reason', 'deadline', v_el -> 'deadline',
    'existing', case when r.id is not null then jsonb_build_object(
        'reviewId', r.id, 'rating', r.rating, 'body', r.body, 'status', r.status, 'editableUntil', r.edit_deadline,
        'editable', (now() <= r.edit_deadline and r.owner_reply is null and r.status in ('published', 'held')),
        'ownerReplied', r.owner_reply is not null) end));
end $$;

create function public.customer_mark_shoot_happened(p_booking_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  b public.bookings%rowtype;
  v_ready timestamptz;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  select * into b from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if b.source <> 'app' or b.status <> 'confirmed' or b.confirmed_at is null then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if b.shoot_marked_by_customer_at is not null then       -- idempotent: không ghi lại
    return jsonb_build_object('ok', true, 'reviewDeadline',
      greatest(b.ends_at + interval '30 days', b.shoot_marked_by_customer_at + interval '14 days'));
  end if;
  v_ready := b.ends_at + interval '7 days';
  if now() < v_ready then
    return public.rpc_error('TOO_SOON') || jsonb_build_object('retryAfterSec', ceil(extract(epoch from (v_ready - now())))::integer);
  end if;
  if now() > b.ends_at + interval '30 days' then return public.rpc_error('WINDOW_CLOSED'); end if;
  if not public.system_rate_limit('mark:' || v_uid::text, 10, 86400) then
    return public.rpc_error('RATE_LIMITED');
  end if;
  update public.bookings set shoot_marked_by_customer_at = now() where id = b.id;
  insert into public.booking_events (booking_id, owner_id, actor, event) values (b.id, b.owner_id, 'client', 'shoot_marked');
  return jsonb_build_object('ok', true,
    'reviewDeadline', greatest(b.ends_at + interval '30 days', now() + interval '14 days'));
end $$;

-- Ánh xạ reason của review_eligible → lỗi RPC (§5.3).
create function public.internal_review_error(p_reason text) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select case p_reason
    when 'WINDOW_CLOSED' then public.rpc_error('WINDOW_CLOSED')
    when 'ALREADY_REVIEWED' then public.rpc_error('ALREADY_EXISTS')
    when 'ACCOUNT_INACTIVE' then public.rpc_error('FORBIDDEN')
    else public.rpc_error_detail('NOT_ELIGIBLE', null, array[p_reason]) end
$$;
revoke all on function public.internal_review_error(text) from public, anon, authenticated, service_role;

-- Mã rủi ro cho nội dung + tài khoản (BR-70). Không gồm CLUSTER (job system_scan_review_risk đặt hồi tố).
create function public.internal_review_risk(p_customer uuid, p_owner uuid, p_body text) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  c public.customer_profiles%rowtype;
  v text[] := '{}';
begin
  select * into c from public.customer_profiles where id = p_customer;
  if public.internal_review_contact_info(p_body) then v := array_append(v, 'CONTACT_INFO'); end if;
  if c.created_at > now() - interval '7 days' then v := array_append(v, 'NEW_ACCOUNT'); end if;
  if c.device_hash is not null and exists (
       select 1 from public.reviews r join public.customer_profiles o on o.id = r.customer_id
        where r.owner_id = p_owner and o.id <> p_customer and o.device_hash = c.device_hash) then
    v := array_append(v, 'SAME_DEVICE');
  end if;
  return v;
end $$;
revoke all on function public.internal_review_risk(uuid, uuid, text) from public, anon, authenticated, service_role;

create function public.customer_submit_review(
  p_booking_id uuid, p_rating smallint, p_body text default null, p_author_display text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  b public.bookings%rowtype;
  v_el jsonb;
  v_body text := nullif(btrim(p_body), '');
  v_author text := nullif(btrim(p_author_display), '');
  v_risk text[];
  v_status text;
  v_id uuid;
  v_deadline timestamptz := now() + interval '7 days';
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if p_rating is null or p_rating not between 1 and 5 or char_length(v_body) > 1000
     or v_body ~ '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]'
     or char_length(v_author) > 40 or (v_author is not null and public.internal_review_contact_info(v_author)) then
    return public.rpc_error('VALIDATION');
  end if;
  select * into b from public.bookings where id = p_booking_id and customer_id = v_uid and deleted_at is null;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  v_el := public.review_eligible(b.id, v_uid);
  if not (v_el ->> 'eligible')::boolean then return public.internal_review_error(v_el ->> 'reason'); end if;
  if not public.system_rate_limit('rev:' || v_uid::text, 10, 86400) then return public.rpc_error('RATE_LIMITED'); end if;

  v_risk := public.internal_review_risk(v_uid, b.owner_id, v_body);
  v_status := case when cardinality(v_risk) > 0 then 'held' else 'published' end;
  begin
    insert into public.reviews (booking_id, owner_id, customer_id, rating, body, author_display, status, hold_reason_codes, edit_deadline)
    values (b.id, b.owner_id, v_uid, p_rating, v_body,
            coalesce(v_author, public.internal_author_display((select display_name from public.customer_profiles where id = v_uid))),
            v_status, v_risk, v_deadline)
    returning id into v_id;
  exception when unique_violation then
    return public.rpc_error('ALREADY_EXISTS');
  end;
  insert into public.booking_events (booking_id, owner_id, actor, event, data)
  values (b.id, b.owner_id, 'client', 'review_posted', jsonb_build_object('reviewId', v_id, 'status', v_status));
  if v_status = 'published' then
    -- gộp theo giờ: nhiều đánh giá trong 1 giờ → một tin; không nội dung, không tên khách
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (b.owner_id, 'review_received', 'review_received:' || b.owner_id::text || ':' || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'),
            '{}'::jsonb)
    on conflict (dedupe_key) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'reviewId', v_id, 'status', v_status, 'editableUntil', v_deadline);
end $$;

create function public.customer_update_review(
  p_review_id uuid, p_rating smallint, p_body text default null, p_author_display text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  r public.reviews%rowtype;
  v_body text := nullif(btrim(p_body), '');
  v_author text := nullif(btrim(p_author_display), '');
  v_risk text[];
  v_status text;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if p_rating is null or p_rating not between 1 and 5 or char_length(v_body) > 1000
     or v_body ~ '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]'
     or char_length(v_author) > 40 or (v_author is not null and public.internal_review_contact_info(v_author)) then
    return public.rpc_error('VALIDATION');
  end if;
  select * into r from public.reviews where id = p_review_id and customer_id = v_uid for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  -- D6: trong 7 ngày VÀ trước khi thợ trả lời; hàng đã bị ẩn bởi vận hành không sửa được
  if now() > r.edit_deadline or r.owner_reply is not null or r.status not in ('published', 'held') then
    return public.rpc_error('WINDOW_CLOSED');
  end if;
  -- bản sửa qua bộ lọc lại: có tín hiệu → held; đang held thì giữ held (chỉ vận hành mở)
  v_risk := public.internal_review_risk(v_uid, r.owner_id, v_body);
  v_status := case when r.status = 'held' or cardinality(v_risk) > 0 then 'held' else 'published' end;
  update public.reviews
     set rating = p_rating, body = v_body, author_display = coalesce(v_author, r.author_display), edited_at = now(),
         status = v_status,
         hold_reason_codes = (select coalesce(array_agg(distinct x), '{}') from unnest(r.hold_reason_codes || v_risk) x)
   where id = r.id;
  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, data)
  values ('customer', v_uid, r.owner_id, v_uid, 'review_edited', jsonb_build_object('reviewId', r.id));
  return jsonb_build_object('ok', true, 'status', v_status);
end $$;

-- ============================================================ thợ
create function public.owner_reply_review(p_review_id uuid, p_reply text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  r public.reviews%rowtype;
  v_reply text := nullif(btrim(p_reply), '');
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then return public.rpc_error('NOT_FOUND'); end if;
  select * into r from public.reviews where id = p_review_id and owner_id = v_uid and status = 'published' for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if r.owner_reply is not null then return public.rpc_error('ALREADY_EXISTS'); end if;
  if v_reply is null or char_length(v_reply) > 500 then return public.rpc_error('VALIDATION'); end if;
  if public.internal_review_contact_info(v_reply) or v_reply ~ '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    return public.rpc_error_detail('VALIDATION', 'CONTENT_REJECTED');
  end if;
  if not public.system_rate_limit('orp:' || v_uid::text, 30, 86400) then return public.rpc_error('RATE_LIMITED'); end if;
  update public.reviews set owner_reply = v_reply, owner_replied_at = now() where id = r.id;
  if r.customer_id is not null then
    perform public.internal_enqueue_customer_notification(r.customer_id, 'review_replied', 'review_replied:' || r.id::text,
                                                          '{}'::jsonb);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Báo cáo đánh giá (F-T10). Kiểu `customer` thêm ở bước I (create or replace cùng chữ ký).
create function public.owner_report(p_target_type text, p_target_id uuid, p_reason text, p_detail text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  r public.reviews%rowtype;
  v_detail text := nullif(btrim(p_detail), '');
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then return public.rpc_error('NOT_FOUND'); end if;
  if p_target_type is distinct from 'review' or char_length(v_detail) > 1000 then return public.rpc_error('VALIDATION'); end if;
  if p_reason is null or p_reason not in ('fake_review', 'harassment', 'wrong_info', 'spam', 'inappropriate', 'coerced_review') then
    return public.rpc_error_detail('VALIDATION', 'REASON_INVALID');
  end if;
  select * into r from public.reviews where id = p_target_id and owner_id = v_uid and status in ('published', 'hidden');
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if not public.system_rate_limit('orep:' || v_uid::text, 10, 86400) then return public.rpc_error('RATE_LIMITED'); end if;
  begin
    insert into public.abuse_reports (target_owner_id, target_type, target_id, reason, detail, reporter_id, reporter_role, severity, snapshot)
    values (v_uid, 'review', r.id, p_reason, v_detail, v_uid, 'owner', public.internal_report_severity(p_reason, 'review'),
            jsonb_build_object('reviewId', r.id, 'rating', r.rating, 'body', r.body, 'reviewStatus', r.status));
  exception when unique_violation then
    return public.rpc_error('ALREADY_EXISTS');
  end;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ công khai (service_role): K2b
create function public.public_get_reviews(p_slug text, p_cursor integer default 0, p_limit integer default 10) returns jsonb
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
           'rating', x.rating, 'body', x.body, 'authorDisplay', x.author_display, 'shootMonth', x.shoot_month,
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

-- ============================================================ grants
revoke all on function
  public.customer_save_photographer(text), public.customer_unsave_photographer(text), public.customer_get_saved_ids(),
  public.customer_list_saved(jsonb, integer), public.customer_get_review_context(uuid),
  public.customer_mark_shoot_happened(uuid), public.customer_submit_review(uuid, smallint, text, text),
  public.customer_update_review(uuid, smallint, text, text),
  public.owner_reply_review(uuid, text), public.owner_report(text, uuid, text, text),
  public.public_get_reviews(text, integer, integer)
from public, anon, authenticated;
grant execute on function
  public.customer_save_photographer(text), public.customer_unsave_photographer(text), public.customer_get_saved_ids(),
  public.customer_list_saved(jsonb, integer), public.customer_get_review_context(uuid),
  public.customer_mark_shoot_happened(uuid), public.customer_submit_review(uuid, smallint, text, text),
  public.customer_update_review(uuid, smallint, text, text),
  public.owner_reply_review(uuid, text), public.owner_report(text, uuid, text, text)
to authenticated;
grant execute on function public.public_get_reviews(text, integer, integer) to service_role;
