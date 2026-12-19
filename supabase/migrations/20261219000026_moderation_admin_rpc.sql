-- Bước I — phần 2/3: RPC vận hành (docs/28 §5.7; P28-35, P28-36, P28-46, P28-52, P28-60; BR-59, BR-68, BR-71, BR-72).
-- Chỉ service_role; p_actor bắt buộc (operators còn hiệu lực), p_reason ≥ 5 ký tự; mọi hàm ghi audit_log(actor='operator', actor_id=p_actor).

-- ============================================================ báo cáo
create function public.admin_list_reports(
  p_target_type text default null, p_status text default 'open', p_severity text default null,
  p_cursor integer default 0, p_limit integer default 20, p_actor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_cursor, 0), 0);
  v_items jsonb;
begin
  perform public.internal_require_operator(p_actor);
  if (p_target_type is not null and p_target_type not in ('profile', 'media', 'review', 'customer', 'booking'))
     or p_status is null or p_status not in ('open', 'in_review', 'actioned', 'dismissed', 'all')
     or (p_severity is not null and p_severity not in ('s1', 's2', 's3')) then
    return public.rpc_error('VALIDATION');
  end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'reportId', x.id, 'targetType', x.target_type, 'targetId', x.target_id, 'targetOwnerId', x.target_owner_id,
           'targetSlug', x.target_slug, 'reason', x.reason, 'detail', x.detail, 'severity', x.severity, 'status', x.status,
           'reporterRole', x.reporter_role, 'claimBasis', x.claim_basis, 'snapshot', x.snapshot, 'createdAt', x.created_at,
           'resolution', x.resolution, 'handledAt', x.handled_at,
           'openCountSameTarget', x.same_open))
         order by x.sev_rank, x.created_at, x.id), '[]'::jsonb)
    into v_items
    from (select r.*, case r.severity when 's1' then 1 when 's2' then 2 else 3 end as sev_rank,
                 (select count(*) from public.abuse_reports o
                   where o.status in ('open', 'in_review') and o.target_type = r.target_type
                     and coalesce(o.target_id, o.target_owner_id) is not distinct from coalesce(r.target_id, r.target_owner_id)) as same_open
            from public.abuse_reports r
           where (p_target_type is null or r.target_type = p_target_type)
             and (p_status = 'all' or r.status = p_status)
             and (p_severity is null or r.severity = p_severity)
           order by case r.severity when 's1' then 1 when 's2' then 2 else 3 end, r.created_at, r.id
           limit v_limit offset v_offset) x;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then v_offset + v_limit end);
end $$;

-- Xử lý báo cáo + hành động đi kèm trong cùng transaction (thay dần admin_close_report).
create function public.admin_resolve_report(p_report_id uuid, p_resolution text, p_action text, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.abuse_reports%rowtype;
  v_subject_type text;
  v_subject uuid;
  v_level smallint;
  v_kind text;
  v_customer uuid;
  v_owner uuid;
  v_res jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_resolution is null or p_resolution not in ('no_action', 'hidden', 'removed', 'suspended', 'warned')
     or p_action is null or p_action not in ('none', 'warn', 'hide_media', 'hide_review', 'discovery_hidden', 'restrict_customer',
                                             'suspend_owner', 'suspend_customer', 'terminate') then
    return public.rpc_error('VALIDATION');
  end if;
  select * into r from public.abuse_reports where id = p_report_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if r.status not in ('open', 'in_review') then return public.rpc_error('INVALID_TRANSITION'); end if;

  -- đối tượng bị báo cáo
  v_owner := case when r.target_type in ('profile', 'media', 'booking') then r.target_owner_id end;
  v_customer := case when r.target_type = 'customer'
                     then (select id from public.customer_profiles where id = r.target_id) end;
  if p_action <> 'none' then
    case p_action
      when 'warn' then
        if r.target_type = 'media' then v_subject_type := 'media'; v_subject := r.target_id;
        elsif r.target_type = 'review' then v_subject_type := 'review'; v_subject := r.target_id;
        elsif r.target_type = 'customer' then v_subject_type := 'customer'; v_subject := v_customer;
        else v_subject_type := 'profile'; v_subject := v_owner; end if;
        v_level := 0; v_kind := 'warning';
      when 'hide_media' then
        if r.target_type <> 'media' then return public.rpc_error('VALIDATION'); end if;
        v_subject_type := 'media'; v_subject := r.target_id; v_level := 1; v_kind := 'hide_content';
      when 'hide_review' then
        if r.target_type <> 'review' then return public.rpc_error('VALIDATION'); end if;
        v_subject_type := 'review'; v_subject := r.target_id; v_level := 1; v_kind := 'hide_content';
      when 'discovery_hidden' then
        if v_owner is null then return public.rpc_error('VALIDATION'); end if;
        v_subject_type := 'profile'; v_subject := v_owner; v_level := 2; v_kind := 'discovery_hidden';
      when 'restrict_customer' then
        if v_customer is null then return public.rpc_error_detail('VALIDATION', 'NO_CUSTOMER_ACCOUNT'); end if;
        v_subject_type := 'customer'; v_subject := v_customer; v_level := 2; v_kind := 'restrict_customer';
      when 'suspend_owner' then
        if v_owner is null then return public.rpc_error('VALIDATION'); end if;
        v_subject_type := 'profile'; v_subject := v_owner; v_level := 3; v_kind := 'suspend_profile';
      when 'suspend_customer' then
        if v_customer is null then return public.rpc_error_detail('VALIDATION', 'NO_CUSTOMER_ACCOUNT'); end if;
        v_subject_type := 'customer'; v_subject := v_customer; v_level := 3; v_kind := 'suspend_customer';
      else   -- terminate
        if v_customer is not null then v_subject_type := 'customer'; v_subject := v_customer;
        elsif v_owner is not null then v_subject_type := 'profile'; v_subject := v_owner;
        else return public.rpc_error('VALIDATION'); end if;
        v_level := 4; v_kind := 'terminate';
    end case;
    v_res := public.internal_apply_moderation_action(v_subject_type, v_subject, v_level, v_kind,
               left('REPORT_' || upper(r.reason), 40), null, r.id, p_actor, false, p_reason);
    if not coalesce((v_res ->> 'ok')::boolean, false) then return v_res; end if;
  end if;

  update public.abuse_reports
     set status = case when p_action = 'none' then 'dismissed' else 'actioned' end, resolution = p_resolution,
         handled_by = p_actor, handled_at = now(), closed_at = now()
   where id = r.id;
  update public.moderation_items set status = 'decided', decided_at = now()
   where subject_type = 'report' and subject_id = r.id and status <> 'decided';
  insert into public.moderation_decisions (subject_type, subject_id, decision, reason_code, note, decided_by)
  values ('report', r.id, case when p_action = 'none' then 'reject' else 'approve' end, null, left(p_reason, 500), p_actor);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, r.target_owner_id, 'report_resolved', p_reason,
          jsonb_build_object('reportId', r.id, 'resolution', p_resolution, 'action', p_action));
  -- kết quả ngắn cho người báo có tài khoản
  if r.reporter_id is not null then
    if r.reporter_role = 'customer' then
      perform public.internal_enqueue_customer_notification(r.reporter_id, 'report_resolved', 'report_resolved:' || r.id::text, '{}'::jsonb);
    else
      insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
      values (r.reporter_id, 'report_resolved', 'report_resolved:' || r.id::text, '{}'::jsonb) on conflict (dedupe_key) do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'status', case when p_action = 'none' then 'dismissed' else 'actioned' end);
end $$;

-- ============================================================ hành động kiểm duyệt bậc 0–4
create function public.admin_apply_moderation_action(
  p_subject_type text, p_subject_id uuid, p_level smallint, p_kind text, p_reason_code text, p_expires_at timestamptz,
  p_report_id uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_report_id is not null and not exists (select 1 from public.abuse_reports where id = p_report_id) then
    return public.rpc_error('NOT_FOUND');
  end if;
  return public.internal_apply_moderation_action(p_subject_type, p_subject_id, p_level, p_kind, p_reason_code, p_expires_at,
                                                 p_report_id, p_actor, false, p_reason);
end $$;

create function public.admin_revoke_moderation_action(p_action_id bigint, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  return public.internal_revoke_moderation_action(p_action_id, p_actor, p_reason);
end $$;

-- ============================================================ đánh giá
-- Lệch nhỏ so với §5.7: thêm p_reason (mọi admin_* mới đều bắt buộc lý do ghi audit) bên cạnh p_reason_code.
create function public.admin_hide_review(p_review_id uuid, p_reason_code text, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  rv public.reviews%rowtype;
  v_res jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  -- BR-68: lý do thuộc danh sách báo cáo đánh giá; không có lý do "điểm thấp"
  if p_reason_code is null or p_reason_code not in ('fake_review', 'harassment', 'wrong_info', 'spam', 'inappropriate', 'coerced_review', 'contact_info', 'other') then
    return public.rpc_error('VALIDATION');
  end if;
  select * into rv from public.reviews where id = p_review_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if rv.status not in ('published', 'held') then return public.rpc_error('INVALID_TRANSITION'); end if;
  v_res := public.internal_apply_moderation_action('review', rv.id, 1::smallint, 'hide_content', upper(p_reason_code), null, null, p_actor, false, p_reason);
  return v_res;
end $$;

create function public.admin_restore_review(p_review_id uuid, p_reason_code text, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  rv public.reviews%rowtype;
  v_action bigint;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_reason_code is null or p_reason_code !~ '^[A-Za-z0-9_]{1,40}$' then return public.rpc_error('VALIDATION'); end if;
  select * into rv from public.reviews where id = p_review_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if rv.status = 'published' then return public.rpc_error('INVALID_TRANSITION'); end if;
  if rv.status = 'hidden' then
    for v_action in select id from public.moderation_actions
                     where subject_type = 'review' and subject_id = rv.id and kind = 'hide_content' and active loop
      perform public.internal_revoke_moderation_action(v_action, p_actor, p_reason);
    end loop;
    update public.reviews set status = 'published', hidden_reason_code = null where id = rv.id and status = 'hidden';
  else
    update public.reviews set status = 'published' where id = rv.id;
    -- held → published: bắt đầu tính điểm (trigger) và báo thợ có đánh giá mới
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (rv.owner_id, 'review_received', 'review_received:' || rv.owner_id::text || ':' || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'), '{}'::jsonb)
    on conflict (dedupe_key) do nothing;
  end if;
  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, reason, data)
  values ('operator', p_actor, rv.owner_id, rv.customer_id, 'review_restored', p_reason,
          jsonb_build_object('reviewId', rv.id, 'from', rv.status, 'reasonCode', p_reason_code));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_set_review_counts(p_review_id uuid, p_counts boolean, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  rv public.reviews%rowtype;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_counts is null then return public.rpc_error('VALIDATION'); end if;
  select * into rv from public.reviews where id = p_review_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  update public.reviews set counts_in_score = p_counts where id = rv.id;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, rv.owner_id, 'review_counts_set', p_reason, jsonb_build_object('reviewId', rv.id, 'counts', p_counts));
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ khoá khách
create function public.admin_suspend_customer(p_customer uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if not exists (select 1 from public.customer_profiles where id = p_customer and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  return public.internal_apply_moderation_action('customer', p_customer, 3::smallint, 'suspend_customer', 'OPERATOR_SUSPEND', null, null,
                                                 p_actor, false, p_reason);
end $$;

create function public.admin_unsuspend_customer(p_customer uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_action bigint;
  v_any boolean := false;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if not exists (select 1 from public.customer_profiles where id = p_customer and status = 'suspended') then
    return public.rpc_error('NOT_FOUND');
  end if;
  for v_action in select id from public.moderation_actions
                   where customer_id = p_customer and subject_type = 'customer' and kind in ('suspend_customer', 'terminate') and active loop
    perform public.internal_revoke_moderation_action(v_action, p_actor, p_reason);
    v_any := true;
  end loop;
  if not v_any then   -- khoá cũ không có hàng moderation_actions
    update public.customer_profiles set status = 'active', status_reason = null where id = p_customer;
    insert into public.audit_log (actor, actor_id, subject_user_id, action, reason)
    values ('operator', p_actor, p_customer, 'customer_unsuspended', p_reason);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ thống kê vùng + bằng chứng booking
create function public.admin_region_stats(p_actor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  return jsonb_build_object('ok', true, 'regions', coalesce((
    select jsonb_agg(jsonb_build_object('regionId', g.id, 'slug', g.slug, 'name', g.name, 'active', g.active,
      'listed', (select count(*) from public.photographer_regions r join public.photographer_public pp on pp.owner_id = r.owner_id
                  where r.region_id = g.id and pp.is_listed),
      'pendingMedia', (select count(distinct m.id) from public.photographer_regions r join public.portfolio_media m on m.owner_id = r.owner_id
                        where r.region_id = g.id and m.status = 'pending_review'))
      order by g.sort_order, g.id) from public.regions g), '[]'::jsonb));
end $$;

-- 27 §7.1: bằng chứng một booking theo yêu cầu hợp lệ. Không public_token, không tài khoản đầy đủ, SĐT bị che.
create function public.admin_export_booking_evidence(p_booking_id uuid, p_requester_kind text, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
  v_out jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_requester_kind is null or p_requester_kind not in ('customer', 'authority') then return public.rpc_error('VALIDATION'); end if;
  select * into b from public.bookings where id = p_booking_id;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  select jsonb_build_object(
    'booking', jsonb_strip_nulls(jsonb_build_object(
      'id', b.id, 'status', b.status, 'source', b.source, 'packageName', b.package_name, 'totalVnd', b.total_vnd, 'depositVnd', b.deposit_vnd,
      'startsAt', b.starts_at, 'endsAt', b.ends_at, 'createdAt', b.created_at, 'confirmedAt', b.confirmed_at, 'completedAt', b.completed_at,
      'clientClaimedPaidAt', b.client_claimed_paid_at, 'depositCode', b.deposit_code,
      'clientName', left(b.client_name, 1) || '***', 'clientPhone', left(b.client_phone, 3) || '******' || right(b.client_phone, 3),
      'photographer', jsonb_build_object('slug', p.slug, 'displayName', p.display_name,
                                         'bankAccountLast4', right(p.bank_account_no, 4)))),
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'actor', e.actor, 'event', e.event,
                          'fromStatus', e.from_status, 'toStatus', e.to_status,
                          'data', coalesce((select jsonb_object_agg(k, e.data -> k) from unnest(array['reason', 'via', 'from', 'to']) k
                                             where e.data ? k), '{}'::jsonb)) order by e.created_at, e.id)
                          from public.booking_events e where e.booking_id = b.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'amountVnd', x.amount_vnd, 'confirmedAt', x.confirmed_at)
                          order by x.confirmed_at) from public.payments x where x.booking_id = b.id), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('reportId', r.id, 'reason', r.reason, 'severity', r.severity,
                          'status', r.status, 'createdAt', r.created_at, 'resolution', r.resolution) order by r.created_at)
                          from public.abuse_reports r where r.target_type = 'booking' and r.target_id = b.id), '[]'::jsonb))
    into v_out
    from public.profiles p where p.id = b.owner_id;
  insert into public.audit_log (actor, actor_id, subject_owner_id, subject_user_id, action, reason, data)
  values ('operator', p_actor, b.owner_id, b.customer_id, 'booking_evidence_exported', p_reason,
          jsonb_build_object('bookingId', b.id, 'requesterKind', p_requester_kind));
  return jsonb_build_object('ok', true, 'evidence', v_out);
end $$;

-- ============================================================ grants (service_role only)
revoke all on function
  public.admin_list_reports(text, text, text, integer, integer, uuid),
  public.admin_resolve_report(uuid, text, text, text, uuid),
  public.admin_apply_moderation_action(text, uuid, smallint, text, text, timestamptz, uuid, text, uuid),
  public.admin_revoke_moderation_action(bigint, text, uuid),
  public.admin_hide_review(uuid, text, text, uuid), public.admin_restore_review(uuid, text, text, uuid),
  public.admin_set_review_counts(uuid, boolean, text, uuid),
  public.admin_suspend_customer(uuid, text, uuid), public.admin_unsuspend_customer(uuid, text, uuid),
  public.admin_region_stats(uuid), public.admin_export_booking_evidence(uuid, text, text, uuid)
from public, anon, authenticated;
grant execute on function
  public.admin_list_reports(text, text, text, integer, integer, uuid),
  public.admin_resolve_report(uuid, text, text, text, uuid),
  public.admin_apply_moderation_action(text, uuid, smallint, text, text, timestamptz, uuid, text, uuid),
  public.admin_revoke_moderation_action(bigint, text, uuid),
  public.admin_hide_review(uuid, text, text, uuid), public.admin_restore_review(uuid, text, text, uuid),
  public.admin_set_review_counts(uuid, boolean, text, uuid),
  public.admin_suspend_customer(uuid, text, uuid), public.admin_unsuspend_customer(uuid, text, uuid),
  public.admin_region_stats(uuid), public.admin_export_booking_evidence(uuid, text, text, uuid)
to service_role;
