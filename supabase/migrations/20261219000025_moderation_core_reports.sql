-- Bước I `reports_moderation_ext` (docs/28 §2.13, §2.14, §5.3, §5.4, §5.5, §7; P28-34, P28-46, P28-47, P28-59, P28-60; BR-59, BR-60, BR-68, BR-71, BR-72, X23, X27) — phần 1/3:
-- lõi áp/gỡ hành động kiểm duyệt bậc 0–4, tự ẩn theo mức nghiêm trọng, RPC báo cáo + khiếu nại phía khách/thợ/công khai.
-- abuse_reports (§2.13) đã mở rộng ở migration 20261219000020 (owner_report kiểu review cần); ở đây chỉ thêm hàm.

-- Khách còn quyền xem thông báo/khiếu nại kể cả khi đang `suspended` (internal_require_customer chỉ cho `active`).
create function public.internal_require_customer_any() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null
     or exists (select 1 from auth.users u where u.id = v_uid and u.is_anonymous)
     or not exists (select 1 from public.customer_profiles where id = v_uid and status in ('active', 'suspended')) then
    return null;
  end if;
  return v_uid;
end $$;
revoke all on function public.internal_require_customer_any() from public, anon, authenticated, service_role;

-- ============================================================ áp một hành động kiểm duyệt (BR-71)
-- p_created_by null ⇔ p_auto (X23). Không raise cho lỗi nghiệp vụ. Trả { ok, actionId, duplicate? }.
create function public.internal_apply_moderation_action(
  p_subject_type text, p_subject_id uuid, p_level smallint, p_kind text, p_reason_code text, p_expires_at timestamptz,
  p_report_id uuid, p_created_by uuid, p_auto boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid;          -- thợ bị ảnh hưởng (hồ sơ/ảnh)
  v_customer uuid;       -- khách bị ảnh hưởng (tài khoản, hoặc tác giả đánh giá)
  v_review_owner uuid;   -- chủ hồ sơ của đánh giá bị ẩn
  v_id bigint;
  v_audit text;
  v_actor text := case when p_auto then 'system' else 'operator' end;
  m public.portfolio_media%rowtype;
  rv public.reviews%rowtype;
begin
  if not ((p_kind = 'warning' and p_level = 0)
       or (p_kind = 'hide_content' and p_level = 1 and p_subject_type in ('media', 'review'))
       or (p_kind = 'discovery_hidden' and p_level = 2 and p_subject_type = 'profile')
       or (p_kind = 'restrict_customer' and p_level = 2 and p_subject_type = 'customer')
       or (p_kind = 'suspend_profile' and p_level = 3 and p_subject_type = 'profile')
       or (p_kind = 'suspend_customer' and p_level = 3 and p_subject_type = 'customer')
       or (p_kind = 'terminate' and p_level = 4 and p_subject_type in ('profile', 'customer')))
     or p_subject_type is null or p_subject_type not in ('profile', 'media', 'review', 'customer')
     or p_reason_code is null or p_reason_code !~ '^[A-Za-z0-9_]{1,40}$'
     or (not p_auto and p_created_by is null) or (p_expires_at is not null and p_expires_at <= now()) then
    return public.rpc_error('VALIDATION');
  end if;

  if p_subject_type = 'profile' then
    select id into v_owner from public.profiles where id = p_subject_id and status in ('active', 'suspended');
    if v_owner is null then return public.rpc_error('NOT_FOUND'); end if;
  elsif p_subject_type = 'media' then
    select * into m from public.portfolio_media where id = p_subject_id and status <> 'removed';
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_owner := m.owner_id;
  elsif p_subject_type = 'review' then
    select * into rv from public.reviews where id = p_subject_id;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_customer := rv.customer_id;
    v_review_owner := rv.owner_id;
  else
    select id into v_customer from public.customer_profiles where id = p_subject_id and status in ('active', 'suspended');
    if v_customer is null then return public.rpc_error('NOT_FOUND'); end if;
  end if;

  -- đã có hành động cùng loại còn hiệu lực trên cùng đối tượng → không lặp (kể cả khi job tự ẩn chạy lại)
  if p_kind <> 'warning' then
    select id into v_id from public.moderation_actions
     where kind = p_kind and subject_type = p_subject_type and subject_id = p_subject_id and active
       and (expires_at is null or expires_at > now()) limit 1;
    if v_id is not null then return jsonb_build_object('ok', true, 'actionId', v_id, 'duplicate', true); end if;
  end if;

  insert into public.moderation_actions (level, kind, subject_type, subject_id, owner_id, customer_id, reason_code, report_id,
                                         expires_at, created_by, auto)
  values (p_level, p_kind, p_subject_type, p_subject_id, v_owner, v_customer, p_reason_code, p_report_id,
          p_expires_at, case when p_auto then null else p_created_by end, p_auto)
  returning id into v_id;

  -- hiệu lực
  if p_kind = 'hide_content' and p_subject_type = 'media' then
    update public.portfolio_media set hidden_by_operator = true where id = m.id;
    perform public.refresh_discovery_listing(v_owner);
    v_audit := 'media_hidden';
  elsif p_kind = 'hide_content' then
    update public.reviews set status = 'hidden', hidden_reason_code = p_reason_code where id = rv.id and status in ('published', 'held');
    v_audit := 'review_hidden';
  elsif p_kind = 'discovery_hidden' then
    perform public.refresh_discovery_listing(v_owner);
    v_audit := 'discovery_hidden';
  elsif p_kind in ('suspend_profile', 'terminate') and p_subject_type = 'profile' then
    update public.profiles set status = 'suspended', status_reason = left(coalesce(p_reason, p_reason_code), 300)
     where id = v_owner and status = 'active';
    perform public.refresh_discovery_listing(v_owner);
    v_audit := 'profile_suspended';
  elsif p_kind in ('suspend_customer', 'terminate') and p_subject_type = 'customer' then
    update public.customer_profiles set status = 'suspended', status_reason = left(coalesce(p_reason, p_reason_code), 300)
     where id = v_customer and status = 'active';
    -- huỷ lịch đang chờ cọc của khách (giải phóng giờ); lịch đã xác nhận giữ nguyên
    with c as (
      update public.bookings set status = 'cancelled', cancel_reason = 'customer_suspended'
       where customer_id = v_customer and status = 'awaiting_deposit' and deleted_at is null
      returning id, owner_id
    )
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status, data)
    select id, owner_id, 'operator', 'cancelled', 'awaiting_deposit', 'cancelled', jsonb_build_object('reason', 'customer_suspended') from c;
    begin
      delete from auth.sessions where user_id = v_customer;       -- thu hồi phiên
    exception when others then
      null;
    end;
    v_audit := 'customer_suspended';
  elsif p_kind = 'restrict_customer' then
    v_audit := 'customer_restricted';
  else
    v_audit := 'warning_issued';
  end if;

  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, reason, data)
  values (v_actor, case when p_auto then null else p_created_by end, coalesce(v_owner, v_review_owner), v_customer, v_audit, p_reason,
          jsonb_build_object('actionId', v_id, 'kind', p_kind, 'level', p_level, 'reasonCode', p_reason_code,
                             'subjectType', p_subject_type, 'subjectId', p_subject_id, 'auto', p_auto));

  -- BR-72: bên bị xử lý (bậc >= 1) nhận thông báo, không lộ người báo
  if p_level >= 1 then
    if p_kind = 'hide_content' and p_subject_type = 'review' then
      if v_customer is not null then
        perform public.internal_enqueue_customer_notification(v_customer, 'review_hidden', 'review_hidden:' || v_id::text || ':c', '{}'::jsonb);
      end if;
      insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
      values (v_review_owner, 'review_hidden', 'review_hidden:' || v_id::text || ':o', '{}'::jsonb) on conflict (dedupe_key) do nothing;
    elsif p_kind in ('suspend_profile', 'terminate') and v_owner is not null then
      insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
      values (v_owner, 'profile_suspended', 'profile_suspended:' || v_id::text, '{}'::jsonb) on conflict (dedupe_key) do nothing;
    elsif p_kind in ('suspend_customer', 'terminate') and v_customer is not null then
      perform public.internal_enqueue_customer_notification(v_customer, 'account_suspended', 'account_suspended:' || v_id::text, '{}'::jsonb);
    elsif v_customer is not null and p_subject_type = 'customer' then
      perform public.internal_enqueue_customer_notification(v_customer, 'moderation_notice', 'moderation_notice:' || v_id::text, '{}'::jsonb);
    elsif v_owner is not null then
      insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
      values (v_owner, 'moderation_notice', 'moderation_notice:' || v_id::text, '{}'::jsonb) on conflict (dedupe_key) do nothing;
    end if;
  end if;

  -- hành động tự động: vào hàng chờ ưu tiên để vận hành xác nhận hoặc gỡ
  if p_auto and p_report_id is not null then
    insert into public.moderation_items (subject_type, subject_id, owner_id, priority, flags)
    values ('report', p_report_id, v_owner, 1, array['AUTO_HIDDEN']) on conflict do nothing;
    update public.moderation_items set flags = array_append(flags, 'AUTO_HIDDEN')
     where subject_type = 'report' and subject_id = p_report_id and not ('AUTO_HIDDEN' = any (flags));
  end if;
  return jsonb_build_object('ok', true, 'actionId', v_id);
end $$;
revoke all on function public.internal_apply_moderation_action(text, uuid, smallint, text, text, timestamptz, uuid, uuid, boolean, text)
  from public, anon, authenticated, service_role;

-- ============================================================ gỡ một hành động (BR-71; p_actor null = hệ thống/hết hạn)
create function public.internal_revoke_moderation_action(p_action_id bigint, p_actor uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  x public.moderation_actions%rowtype;
  v_audit text;
begin
  select * into x from public.moderation_actions where id = p_action_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if not x.active then return public.rpc_error('INVALID_TRANSITION'); end if;
  update public.moderation_actions set active = false, revoked_at = now(), revoked_by = p_actor where id = x.id;

  if x.kind = 'hide_content' and x.subject_type = 'media' then
    if not exists (select 1 from public.moderation_actions o where o.id <> x.id and o.active and o.kind = 'hide_content'
                    and o.subject_type = 'media' and o.subject_id = x.subject_id) then
      update public.portfolio_media set hidden_by_operator = false where id = x.subject_id;
    end if;
    perform public.refresh_discovery_listing(x.owner_id);
    v_audit := 'media_restored';
  elsif x.kind = 'hide_content' then
    if not exists (select 1 from public.moderation_actions o where o.id <> x.id and o.active and o.kind = 'hide_content'
                    and o.subject_type = 'review' and o.subject_id = x.subject_id) then
      update public.reviews set status = 'published', hidden_reason_code = null where id = x.subject_id and status = 'hidden';
    end if;
    v_audit := 'review_restored';
  elsif x.kind = 'discovery_hidden' then
    -- mở khoá: thợ phải bật lại có chủ đích (§5.4 owner_set_discovery)
    update public.photographer_public set discovery_enabled = false where owner_id = x.owner_id;
    perform public.refresh_discovery_listing(x.owner_id);
    v_audit := 'discovery_restored';
  elsif x.kind in ('suspend_profile', 'terminate') and x.subject_type = 'profile' then
    if not exists (select 1 from public.moderation_actions o where o.id <> x.id and o.active and o.owner_id = x.owner_id
                    and o.kind in ('suspend_profile', 'terminate') and o.subject_type = 'profile') then
      update public.profiles set status = 'active', status_reason = null where id = x.owner_id and status = 'suspended';
      update public.photographer_public set discovery_enabled = false where owner_id = x.owner_id;
      perform public.refresh_discovery_listing(x.owner_id);
    end if;
    v_audit := 'profile_unsuspended';
  elsif x.kind in ('suspend_customer', 'terminate') and x.subject_type = 'customer' then
    if not exists (select 1 from public.moderation_actions o where o.id <> x.id and o.active and o.customer_id = x.customer_id
                    and o.kind in ('suspend_customer', 'terminate') and o.subject_type = 'customer') then
      update public.customer_profiles set status = 'active', status_reason = null where id = x.customer_id and status = 'suspended';
    end if;
    v_audit := 'customer_unsuspended';
  elsif x.kind = 'restrict_customer' then
    v_audit := 'customer_unrestricted';
  else
    v_audit := 'warning_revoked';
  end if;

  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, reason, data)
  values (case when p_actor is null then 'system' else 'operator' end, p_actor, x.owner_id, x.customer_id, v_audit, p_reason,
          jsonb_build_object('actionId', x.id, 'kind', x.kind, 'level', x.level));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.internal_revoke_moderation_action(bigint, uuid, text) from public, anon, authenticated, service_role;

-- ============================================================ tự ẩn theo mức nghiêm trọng (§2.13, X23)
-- S1 (media minor_content) ẩn ngay; S2: >= 3 nguồn độc lập trong 24 giờ. Chỉ media/profile; review/customer/booking chỉ lên hàng chờ.
create function public.internal_apply_report_severity(p_report_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.abuse_reports%rowtype;
  v_sev text;
  v_sources integer;
  v_code text;
begin
  select * into r from public.abuse_reports where id = p_report_id;
  if not found then return; end if;
  v_sev := coalesce(r.severity, public.internal_report_severity(r.reason, r.target_type));
  if r.severity is distinct from v_sev then
    update public.abuse_reports set severity = v_sev where id = r.id;
  end if;
  if v_sev in ('s1', 's2') then
    insert into public.moderation_items (subject_type, subject_id, owner_id, priority, flags)
    values ('report', r.id, r.target_owner_id, 1, array[upper(v_sev)]) on conflict do nothing;
  end if;
  if r.target_type not in ('media', 'profile') or v_sev not in ('s1', 's2') then return; end if;

  if v_sev = 's1' then
    v_code := 'AUTO_REPORT_S1';
  else
    -- nguồn độc lập = reporter_id khác nhau; khách vãng lai theo ip_hash; hai nguồn cùng device_hash/ip_hash chỉ tính một
    select count(distinct coalesce(cp.device_hash,
                                   case when x.reporter_id is not null then 'u:' || x.reporter_id::text end,
                                   case when x.ip_hash is not null then 'ip:' || x.ip_hash end, 'anon'))
      into v_sources
      from public.abuse_reports x left join public.customer_profiles cp on cp.id = x.reporter_id
     where x.status in ('open', 'in_review') and x.target_type = r.target_type and x.severity in ('s1', 's2')
       and x.created_at > now() - interval '24 hours'
       and (case when r.target_type = 'media' then x.target_id = r.target_id else x.target_owner_id = r.target_owner_id end);
    if v_sources < 3 then return; end if;
    v_code := 'AUTO_REPORT_S2';
  end if;
  if r.target_type = 'media' then
    perform public.internal_apply_moderation_action('media', r.target_id, 1::smallint, 'hide_content', v_code, null, r.id, null, true, null);
  elsif r.target_owner_id is not null then
    perform public.internal_apply_moderation_action('profile', r.target_owner_id, 2::smallint, 'discovery_hidden', v_code, null, r.id, null, true, null);
  end if;
end $$;
revoke all on function public.internal_apply_report_severity(uuid) from public, anon, authenticated, service_role;

-- ============================================================ báo cáo của khách (F-K17)
create function public.customer_report(p_target_type text, p_slug text default null, p_target_id uuid default null,
                                       p_reason text default null, p_detail text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer();
  v_detail text := nullif(btrim(p_detail), '');
  v_owner uuid;
  v_target uuid;
  v_snapshot jsonb;
  v_slug text;
  v_id uuid;
  m public.portfolio_media%rowtype;
  rv public.reviews%rowtype;
  b public.bookings%rowtype;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  if p_target_type is null or p_target_type not in ('profile', 'media', 'review', 'booking') or char_length(v_detail) > 1000 then
    return public.rpc_error('VALIDATION');
  end if;
  if p_reason is null or not (
       (p_target_type = 'profile' and p_reason in ('scam', 'impersonation', 'inappropriate', 'stolen_photo', 'wrong_info', 'spam', 'other'))
    or (p_target_type = 'media' and p_reason in ('stolen_photo', 'inappropriate', 'minor_content', 'spam', 'other'))
    or (p_target_type = 'review' and p_reason in ('fake_review', 'harassment', 'wrong_info', 'spam', 'inappropriate', 'coerced_review', 'other'))
    or (p_target_type = 'booking' and p_reason = 'unpaid_deposit')) then
    return public.rpc_error_detail('VALIDATION', 'REASON_INVALID');
  end if;

  if p_target_type = 'profile' then
    select id, slug into v_owner, v_slug from public.profiles where slug = p_slug and status = 'active';
    if v_owner is null then return public.rpc_error('NOT_FOUND'); end if;
    v_snapshot := jsonb_build_object('slug', v_slug);
  elsif p_target_type = 'media' then
    select * into m from public.portfolio_media where id = p_target_id and status = 'approved' and not hidden_by_owner and not hidden_by_operator;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_owner := m.owner_id; v_target := m.id;
    v_snapshot := jsonb_build_object('mediaId', m.id, 'sha256', m.content_sha256, 'ownerSlug', (select slug from public.profiles where id = m.owner_id));
  elsif p_target_type = 'review' then
    select * into rv from public.reviews where id = p_target_id and status = 'published';
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_owner := rv.owner_id; v_target := rv.id;
    v_snapshot := jsonb_build_object('reviewId', rv.id, 'rating', rv.rating, 'body', rv.body, 'reviewStatus', rv.status);
  else
    select * into b from public.bookings where id = p_target_id and customer_id = v_uid and deleted_at is null;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_owner := b.owner_id; v_target := b.id;
    v_snapshot := jsonb_build_object('bookingId', b.id, 'status', b.status, 'depositVnd', b.deposit_vnd, 'startsAt', b.starts_at,
                                     'claimedPaid', b.client_claimed_paid_at is not null);
  end if;
  if v_owner = v_uid then return public.rpc_error('FORBIDDEN'); end if;
  if not public.system_rate_limit('rep:' || v_uid::text, 10, 86400) then return public.rpc_error('RATE_LIMITED'); end if;
  begin
    insert into public.abuse_reports (target_owner_id, target_slug, target_type, target_id, reason, detail, reporter_id, reporter_role,
                                      severity, snapshot)
    values (v_owner, v_slug, p_target_type, v_target, p_reason, v_detail, v_uid, 'customer',
            public.internal_report_severity(p_reason, p_target_type), v_snapshot)
    returning id into v_id;
  exception when unique_violation then
    return public.rpc_error('ALREADY_EXISTS');
  end;
  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, data)
  values ('customer', v_uid, v_owner, v_uid, 'report_filed', jsonb_build_object('reportId', v_id, 'targetType', p_target_type, 'reason', p_reason));
  perform public.internal_apply_report_severity(v_id);
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ báo cáo của thợ: thêm kiểu `customer` (thay bản review-only của bước F)
create or replace function public.owner_report(p_target_type text, p_target_id uuid, p_reason text, p_detail text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  r public.reviews%rowtype;
  b public.bookings%rowtype;
  v_detail text := nullif(btrim(p_detail), '');
  v_id uuid;
  v_target uuid;
  v_snapshot jsonb;
  v_owner uuid;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then return public.rpc_error('NOT_FOUND'); end if;
  if p_target_type is null or p_target_type not in ('review', 'customer') or char_length(v_detail) > 1000 then
    return public.rpc_error('VALIDATION');
  end if;
  if p_reason is null or not (
       (p_target_type = 'review' and p_reason in ('fake_review', 'harassment', 'wrong_info', 'spam', 'inappropriate', 'coerced_review'))
    or (p_target_type = 'customer' and p_reason in ('harassment', 'fake_booking', 'scam', 'other'))) then
    return public.rpc_error_detail('VALIDATION', 'REASON_INVALID');
  end if;
  if p_target_type = 'review' then
    select * into r from public.reviews where id = p_target_id and owner_id = v_uid and status in ('published', 'hidden');
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_target := r.id; v_owner := v_uid;
    v_snapshot := jsonb_build_object('reviewId', r.id, 'rating', r.rating, 'body', r.body, 'reviewStatus', r.status);
  else
    -- p_target_id là booking_id của thợ (không lộ id khách); báo cáo gắn vào khách của booking đó
    select * into b from public.bookings where id = p_target_id and owner_id = v_uid and deleted_at is null;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
    v_target := coalesce(b.customer_id, b.id);
    v_snapshot := jsonb_build_object('bookingId', b.id, 'customerId', b.customer_id, 'phoneHash', public.internal_phone_hash(b.client_phone),
                                     'bookingStatus', b.status, 'bookingSource', b.source);
  end if;
  if not public.system_rate_limit('orep:' || v_uid::text, 10, 86400) then return public.rpc_error('RATE_LIMITED'); end if;
  begin
    insert into public.abuse_reports (target_owner_id, target_type, target_id, reason, detail, reporter_id, reporter_role, severity, snapshot)
    values (v_owner, p_target_type, v_target, p_reason, v_detail, v_uid, 'owner',
            public.internal_report_severity(p_reason, p_target_type), v_snapshot)
    returning id into v_id;
  exception when unique_violation then
    return public.rpc_error('ALREADY_EXISTS');
  end;
  perform public.internal_apply_report_severity(v_id);
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ báo cáo công khai (service_role)
-- public_report_profile giữ chữ ký (web vãng lai); thêm: mức nghiêm trọng + tự ẩn.
create or replace function public.public_report_profile(p_slug text, p_reason text, p_detail text, p_contact text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid;
  v_id uuid;
begin
  select id into v_owner from public.profiles where slug = p_slug;
  begin
    insert into public.abuse_reports (target_owner_id, target_slug, target_type, reason, detail, reporter_contact, reporter_role, severity)
    values (v_owner, p_slug, 'profile', p_reason, nullif(btrim(p_detail), ''), nullif(btrim(p_contact), ''), 'visitor',
            public.internal_report_severity(p_reason, 'profile'))
    returning id into v_id;
  exception when check_violation or not_null_violation then
    return public.rpc_error('VALIDATION');
  end;
  if v_owner is not null then perform public.internal_apply_report_severity(v_id); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.public_report_media(p_media_id uuid, p_reason text, p_detail text, p_contact text, p_claim_basis text, p_ip_hash text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.portfolio_media%rowtype;
  v_detail text := nullif(btrim(p_detail), '');
  v_contact text := nullif(btrim(p_contact), '');
  v_id uuid;
begin
  if p_ip_hash is null or char_length(p_ip_hash) not between 8 and 128 or char_length(v_detail) > 1000 or char_length(v_contact) > 200 then
    return public.rpc_error('VALIDATION');
  end if;
  if p_reason is null or p_reason not in ('stolen_photo', 'inappropriate', 'minor_content', 'image_rights', 'spam', 'other')
     or (p_claim_basis is not null and p_claim_basis not in ('author', 'depicted_person', 'guardian'))
     or (p_reason in ('image_rights', 'stolen_photo') and (v_contact is null or p_claim_basis is null)) then
    return public.rpc_error_detail('VALIDATION', 'REASON_INVALID');
  end if;
  select * into m from public.portfolio_media where id = p_media_id and status = 'approved' and not hidden_by_owner and not hidden_by_operator;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if exists (select 1 from public.abuse_reports where target_type = 'media' and target_id = m.id and ip_hash = p_ip_hash
                and status in ('open', 'in_review')) then
    return public.rpc_error('ALREADY_EXISTS');
  end if;
  if not public.system_rate_limit('repm:' || p_ip_hash, 10, 86400) then return public.rpc_error('RATE_LIMITED'); end if;
  insert into public.abuse_reports (target_owner_id, target_type, target_id, reason, detail, reporter_contact, reporter_role, ip_hash,
                                    severity, claim_basis, snapshot)
  values (m.owner_id, 'media', m.id, p_reason, v_detail, left(v_contact, 100), 'visitor', p_ip_hash,
          public.internal_report_severity(p_reason, 'media'), p_claim_basis,
          jsonb_build_object('mediaId', m.id, 'sha256', m.content_sha256, 'ownerSlug', (select slug from public.profiles where id = m.owner_id)))
  returning id into v_id;
  insert into public.audit_log (actor, subject_owner_id, action, data)
  values ('system', m.owner_id, 'report_filed', jsonb_build_object('reportId', v_id, 'targetType', 'media', 'reason', p_reason));
  perform public.internal_apply_report_severity(v_id);
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ khiếu nại (BR-59, BR-72): 1 lần/đối tượng, 14 ngày
create function public.internal_appeal_action(p_action_id bigint, p_body text, p_role text, p_uid uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  x public.moderation_actions%rowtype;
  v_body text := btrim(p_body);
  v_appeal bigint;
begin
  select * into x from public.moderation_actions
   where id = p_action_id and level >= 1 and ((p_role = 'owner' and owner_id = p_uid) or (p_role = 'customer' and customer_id = p_uid));
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if v_body is null or char_length(v_body) not between 1 and 1000 then return public.rpc_error('VALIDATION'); end if;
  if exists (select 1 from public.moderation_appeals where action_id = x.id) then return public.rpc_error('ALREADY_EXISTS'); end if;
  if x.created_at < now() - interval '14 days' then return public.rpc_error('WINDOW_CLOSED'); end if;
  insert into public.moderation_appeals (subject_type, action_id, appellant_id, appellant_role, body)
  values ('action', x.id, p_uid, p_role, v_body) returning id into v_appeal;
  insert into public.moderation_items (subject_type, subject_num, owner_id, priority, flags)
  values ('appeal', v_appeal, x.owner_id, 1, '{}');
  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, data)
  values (p_role, p_uid, x.owner_id, case when p_role = 'customer' then p_uid end, 'action_appealed',
          jsonb_build_object('actionId', x.id, 'appealId', v_appeal));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.internal_appeal_action(bigint, text, text, uuid) from public, anon, authenticated, service_role;

create function public.customer_appeal_action(p_action_id bigint, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer_any();
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  return public.internal_appeal_action(p_action_id, p_body, 'customer', v_uid);
end $$;

create function public.owner_appeal_action(p_action_id bigint, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then return public.rpc_error('NOT_FOUND'); end if;
  return public.internal_appeal_action(p_action_id, p_body, 'owner', v_uid);
end $$;

-- Thông báo từ Shotbook cho khách (X27): hành động bậc >= 1 trong 12 tháng. Không lộ người báo, ghi chú nội bộ, report_id.
create function public.customer_list_moderation_notices(p_cursor timestamptz default null, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.internal_require_customer_any();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_items jsonb;
begin
  if v_uid is null then return public.rpc_error('ACCOUNT_REQUIRED'); end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'actionId', t.id, 'kind', t.kind, 'level', t.level, 'reasonCode', t.reason_code, 'createdAt', t.created_at,
           'expiresAt', t.expires_at, 'active', t.active,
           'appealable', t.appeal_id is null and t.created_at > now() - interval '14 days',
           'appealDeadline', case when t.appeal_id is null then t.created_at + interval '14 days' end,
           'appeal', case when t.appeal_id is not null then jsonb_build_object('status', t.appeal_status, 'decidedAt', t.decided_at,
                                                                               'decisionReasonCode', t.decision_reason_code) end))
         order by t.created_at desc), '[]'::jsonb)
    into v_items
    from (select x.*, a.id as appeal_id, a.status as appeal_status, a.decided_at, a.decision_reason_code
            from public.moderation_actions x left join public.moderation_appeals a on a.action_id = x.id
           where x.customer_id = v_uid and x.level >= 1 and x.created_at > now() - interval '12 months'
             and (p_cursor is null or x.created_at < p_cursor)
           order by x.created_at desc limit v_limit) t;
  return jsonb_build_object('ok', true, 'items', v_items);
end $$;

-- ============================================================ grants
revoke all on function
  public.customer_report(text, text, uuid, text, text), public.customer_appeal_action(bigint, text),
  public.owner_appeal_action(bigint, text), public.customer_list_moderation_notices(timestamptz, integer),
  public.owner_report(text, uuid, text, text), public.public_report_media(uuid, text, text, text, text, text),
  public.public_report_profile(text, text, text, text)
from public, anon, authenticated;
grant execute on function
  public.customer_report(text, text, uuid, text, text), public.customer_appeal_action(bigint, text),
  public.owner_appeal_action(bigint, text), public.customer_list_moderation_notices(timestamptz, integer),
  public.owner_report(text, uuid, text, text)
to authenticated;
grant execute on function
  public.public_report_media(uuid, text, text, text, text, text), public.public_report_profile(text, text, text, text)
to service_role;
