-- Bước I — phần 3/3: admin_decide_appeal dùng lõi gỡ hành động (khôi phục đối tượng + thông báo đúng audience), thêm p_actor cho admin_*
-- cũ (drop chữ ký cũ, p_actor default null: null = hành vi cũ không ghi actor; có actor = kiểm operators + ghi actor_id), job hết hạn hành động.

-- ============================================================ admin_decide_appeal (create or replace, cùng chữ ký 20261219000009)
create or replace function public.admin_decide_appeal(
  p_appeal_id bigint, p_decision text, p_reason_code text, p_reason text, p_actor uuid, p_force_same_actor boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.moderation_appeals%rowtype;
  m public.portfolio_media%rowtype;
  x public.moderation_actions%rowtype;
  v_owner uuid;
  v_orig_by uuid;
  v_orig_at timestamptz;
  v_res jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_decision is null or p_decision not in ('upheld', 'rejected') or p_reason_code is null
     or p_reason_code !~ '^[A-Za-z0-9_]{1,40}$' then
    return public.rpc_error('VALIDATION');
  end if;
  select * into a from public.moderation_appeals where id = p_appeal_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if a.status <> 'open' then return public.rpc_error('INVALID_TRANSITION'); end if;

  if a.subject_type = 'media' then
    select * into m from public.portfolio_media where id = a.media_id for update;
    v_owner := m.owner_id; v_orig_by := m.reviewed_by; v_orig_at := m.reviewed_at;
  else
    select * into x from public.moderation_actions where id = a.action_id for update;
    v_owner := x.owner_id; v_orig_by := x.created_by; v_orig_at := x.created_at;
  end if;
  if v_orig_by is not distinct from p_actor and v_orig_at > now() - interval '24 hours'
     and not coalesce(p_force_same_actor, false) then
    return public.rpc_error_detail('FORBIDDEN', 'SAME_REVIEWER_TOO_SOON');
  end if;

  if p_decision = 'upheld' then
    if a.subject_type = 'media' then
      v_res := public.internal_approve_media(m.id, p_actor, 'rejected', p_reason, p_reason_code);
      if not coalesce((v_res ->> 'ok')::boolean, false) then return v_res; end if;
    else
      -- gỡ hành động kèm khôi phục đối tượng (ảnh/đánh giá/hồ sơ/tài khoản) qua một lõi dùng chung với admin_revoke_moderation_action
      if x.active then
        v_res := public.internal_revoke_moderation_action(x.id, p_actor, p_reason);
        if not coalesce((v_res ->> 'ok')::boolean, false) then return v_res; end if;
      end if;
      insert into public.moderation_decisions (subject_type, subject_id, decision, reason_code, note, decided_by)
      values ('appeal', x.subject_id, 'revoke', p_reason_code, left(p_reason, 500), p_actor);
    end if;
  else
    insert into public.moderation_decisions (subject_type, subject_id, decision, reason_code, note, decided_by)
    values ('appeal', a.media_id, 'reject', p_reason_code, left(p_reason, 500), p_actor);
  end if;

  update public.moderation_appeals
     set status = p_decision, decided_by = p_actor, decision_reason_code = p_reason_code, decided_at = now()
   where id = a.id;
  update public.moderation_items set status = 'decided', decided_at = now()
   where subject_type = 'appeal' and subject_num = a.id and status <> 'decided';
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, v_owner, 'appeal_decided', p_reason,
          jsonb_build_object('appealId', a.id, 'subjectType', a.subject_type, 'result', p_decision, 'reasonCode', p_reason_code));
  if a.appellant_role = 'customer' then
    perform public.internal_enqueue_customer_notification(a.appellant_id, 'appeal_decided', 'appeal_decided:' || a.id::text,
                                                          jsonb_build_object('result', p_decision));
  else
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (a.appellant_id, 'appeal_decided', 'appeal_decided:' || a.id::text, jsonb_build_object('result', p_decision))
    on conflict (dedupe_key) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'status', p_decision);
end $$;


-- ============================================================ admin_* cũ + p_actor (docs/28 §5.7)
drop function public.admin_suspend_profile(uuid, text);
drop function public.admin_unsuspend_profile(uuid, text);
drop function public.admin_set_plan(uuid, date, bigint, text, text);
drop function public.admin_close_report(uuid, text, text);
drop function public.admin_export_owner_data(uuid, text);

create function public.admin_suspend_profile(p_owner uuid, p_reason text, p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.admin_require_reason(p_reason);
  if p_actor is not null then
    perform public.internal_require_operator(p_actor);
    if not exists (select 1 from public.profiles where id = p_owner and status = 'active') then
      return public.rpc_error('NOT_FOUND');
    end if;
    -- BR-71: bậc 3 ghi moderation_actions + audit (profile_suspended) + outbox profile_suspended
    return public.internal_apply_moderation_action('profile', p_owner, 3::smallint, 'suspend_profile', 'OPERATOR_SUSPEND', null, null,
                                                   p_actor, false, p_reason);
  end if;
  update public.profiles set status = 'suspended', status_reason = p_reason where id = p_owner and status = 'active';
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  insert into public.audit_log (actor, subject_owner_id, action, reason) values ('operator', p_owner, 'suspended', p_reason);
  insert into public.notifications_outbox (user_id, kind, payload) values (p_owner, 'profile_suspended', '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_unsuspend_profile(p_owner uuid, p_reason text, p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_action bigint;
  v_any boolean := false;
begin
  perform public.admin_require_reason(p_reason);
  if p_actor is not null then
    perform public.internal_require_operator(p_actor);
    if not exists (select 1 from public.profiles where id = p_owner and status = 'suspended') then
      return public.rpc_error('NOT_FOUND');
    end if;
    for v_action in select id from public.moderation_actions
                     where owner_id = p_owner and subject_type = 'profile' and kind in ('suspend_profile', 'terminate') and active loop
      perform public.internal_revoke_moderation_action(v_action, p_actor, p_reason);
      v_any := true;
    end loop;
    if v_any then return jsonb_build_object('ok', true); end if;
  end if;
  update public.profiles set status = 'active', status_reason = null where id = p_owner and status = 'suspended';
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  -- §5.4: mở khoá → thợ bật lại Khám phá có chủ đích
  update public.photographer_public set discovery_enabled = false where owner_id = p_owner;
  perform public.refresh_discovery_listing(p_owner);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason)
  values ('operator', p_actor, p_owner, case when p_actor is null then 'unsuspended' else 'profile_unsuspended' end, p_reason);
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_set_plan(p_owner uuid, p_until date, p_amount_vnd bigint, p_reference text, p_reason text, p_actor uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  v_start date;
begin
  perform public.admin_require_reason(p_reason);
  if p_actor is not null then perform public.internal_require_operator(p_actor); end if;
  select * into p from public.profiles where id = p_owner and status <> 'deleted' for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  v_start := greatest(current_date, coalesce((p.plan_until at time zone p.timezone)::date, current_date));
  if p_until is null or p_until <= v_start or p_amount_vnd is null or p_amount_vnd <= 0 then
    return public.rpc_error('VALIDATION');
  end if;
  insert into public.subscriptions (owner_id, plan, period_start, period_end, amount_vnd, paid_at, reference)
  values (p_owner, 'pro', v_start, p_until, p_amount_vnd, now(), p_reference);
  update public.profiles
     set plan = 'pro', plan_until = (p_until::timestamp + interval '1 day') at time zone p.timezone
   where id = p_owner;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, p_owner, 'plan_set', p_reason,
          jsonb_build_object('until', p_until, 'amountVnd', p_amount_vnd, 'reference', p_reference));
  insert into public.notifications_outbox (user_id, kind, payload)
  values (p_owner, 'plan_changed', jsonb_build_object('plan', 'pro', 'until', p_until));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_close_report(p_report_id uuid, p_status text, p_reason text, p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_target uuid;
begin
  perform public.admin_require_reason(p_reason);
  if p_actor is not null then perform public.internal_require_operator(p_actor); end if;
  if p_status not in ('actioned', 'dismissed') then return public.rpc_error('VALIDATION'); end if;
  update public.abuse_reports set status = p_status, closed_at = now(), handled_by = p_actor, handled_at = now()
   where id = p_report_id and status in ('open', 'in_review')
  returning target_owner_id into v_target;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  update public.moderation_items set status = 'decided', decided_at = now()
   where subject_type = 'report' and subject_id = p_report_id and status <> 'decided';
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, v_target, 'report_closed', p_reason, jsonb_build_object('reportId', p_report_id, 'status', p_status));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_export_owner_data(p_owner uuid, p_reason text, p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_result jsonb;
begin
  perform public.admin_require_reason(p_reason);
  if p_actor is not null then perform public.internal_require_operator(p_actor); end if;
  select jsonb_build_object(
    'profile', to_jsonb(p) - 'id',
    'packages', coalesce((select jsonb_agg(to_jsonb(k)) from public.packages k where k.owner_id = p.id), '[]'),
    'availability', coalesce((select jsonb_agg(to_jsonb(a)) from public.availability_rules a where a.owner_id = p.id), '[]'),
    'clients', coalesce((select jsonb_agg(to_jsonb(c)) from public.clients c where c.owner_id = p.id), '[]'),
    'bookings', coalesce((select jsonb_agg(to_jsonb(b) - 'public_token') from public.bookings b where b.owner_id = p.id), '[]'),
    'payments', coalesce((select jsonb_agg(to_jsonb(x)) from public.payments x where x.owner_id = p.id), '[]'),
    'subscriptions', coalesce((select jsonb_agg(to_jsonb(s)) from public.subscriptions s where s.owner_id = p.id), '[]'))
    into v_result
    from public.profiles p where p.id = p_owner;
  if v_result is null then return public.rpc_error('NOT_FOUND'); end if;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason)
  values ('operator', p_actor, p_owner, 'data_exported', p_reason);
  return jsonb_build_object('ok', true, 'data', v_result);
end $$;

-- ============================================================ hành động có hạn: hết hạn → gỡ (hệ thống)
create function public.system_expire_moderation_actions() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id bigint;
  n integer := 0;
begin
  for v_id in select id from public.moderation_actions where active and expires_at is not null and expires_at <= now() loop
    perform public.internal_revoke_moderation_action(v_id, null, 'expired');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ============================================================ grants (service_role only)
revoke all on function
  public.admin_suspend_profile(uuid, text, uuid), public.admin_unsuspend_profile(uuid, text, uuid),
  public.admin_set_plan(uuid, date, bigint, text, text, uuid), public.admin_close_report(uuid, text, text, uuid),
  public.admin_export_owner_data(uuid, text, uuid), public.system_expire_moderation_actions(),
  public.admin_decide_appeal(bigint, text, text, text, uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.admin_suspend_profile(uuid, text, uuid), public.admin_unsuspend_profile(uuid, text, uuid),
  public.admin_set_plan(uuid, date, bigint, text, text, uuid), public.admin_close_report(uuid, text, text, uuid),
  public.admin_export_owner_data(uuid, text, uuid), public.system_expire_moderation_actions(),
  public.admin_decide_appeal(bigint, text, text, text, uuid, boolean)
to service_role;

select cron.schedule('shotbook-expire-actions', '50 * * * *', $$select public.system_expire_moderation_actions()$$);
