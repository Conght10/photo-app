-- P5 leftover 3+4 (docs/28 §5.7): mọi admin_* bắt buộc p_reason + p_actor, p_actor phải là operator còn hiệu lực.
-- admin_suspend_profile / admin_unsuspend_profile / admin_set_plan / admin_close_report / admin_export_owner_data bỏ `default null`
-- (và bỏ nhánh "không actor" của 20261219000027). Bỏ default phải drop rồi tạo lại; callers: chỉ pgTAP (03, 28) — không có
-- script/web/Edge nào gọi (scripts/ops-add-operator.sh dùng admin_add_operator, hàm đó vẫn cho bootstrap không actor).
-- admin_set_feature_flag: p_actor bắt buộc, role admin (như admin_add_operator/admin_revoke_operator); audit_log đã có từ trước.

-- Vai trò admin (không chỉ moderator): dùng cho thao tác hệ thống như bật/tắt cờ tính năng.
create function public.internal_require_admin(p_actor uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  if (select o.role from public.operators o where o.user_id = p_actor and o.revoked_at is null) <> 'admin' then
    raise exception 'OPERATOR_REQUIRED' using errcode = '42501';
  end if;
end $$;
revoke all on function public.internal_require_admin(uuid) from public, anon, authenticated, service_role;

-- ============================================================ admin_set_feature_flag
drop function public.admin_set_feature_flag(text, boolean, text, uuid);
create function public.admin_set_feature_flag(p_key text, p_enabled boolean, p_reason text, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_admin(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_enabled is null then
    return public.rpc_error('VALIDATION');
  end if;
  update public.feature_flags
     set enabled = p_enabled, updated_at = now(), updated_by = p_actor
   where key = p_key;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values ('operator', p_actor, 'feature_flag_set', p_reason,
          jsonb_build_object('key', p_key, 'enabled', p_enabled));
  return jsonb_build_object('ok', true, 'key', p_key, 'enabled', p_enabled);
end $$;

-- ============================================================ admin_* cũ: p_actor bắt buộc
drop function public.admin_suspend_profile(uuid, text, uuid);
drop function public.admin_unsuspend_profile(uuid, text, uuid);
drop function public.admin_set_plan(uuid, date, bigint, text, text, uuid);
drop function public.admin_close_report(uuid, text, text, uuid);
drop function public.admin_export_owner_data(uuid, text, uuid);

create function public.admin_suspend_profile(p_owner uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if not exists (select 1 from public.profiles where id = p_owner and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  -- BR-71: bậc 3 ghi moderation_actions + audit (profile_suspended) + outbox profile_suspended
  return public.internal_apply_moderation_action('profile', p_owner, 3::smallint, 'suspend_profile', 'OPERATOR_SUSPEND', null, null,
                                                 p_actor, false, p_reason);
end $$;

create function public.admin_unsuspend_profile(p_owner uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_action bigint;
  v_any boolean := false;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if not exists (select 1 from public.profiles where id = p_owner and status = 'suspended') then
    return public.rpc_error('NOT_FOUND');
  end if;
  for v_action in select id from public.moderation_actions
                   where owner_id = p_owner and subject_type = 'profile' and kind in ('suspend_profile', 'terminate') and active loop
    perform public.internal_revoke_moderation_action(v_action, p_actor, p_reason);
    v_any := true;
  end loop;
  if v_any then return jsonb_build_object('ok', true); end if;
  -- Hồ sơ bị khoá từ trước khi có moderation_actions (không có dòng nào đang hiệu lực): mở khoá trực tiếp.
  update public.profiles set status = 'active', status_reason = null where id = p_owner and status = 'suspended';
  -- §5.4: mở khoá → thợ bật lại Khám phá có chủ đích
  update public.photographer_public set discovery_enabled = false where owner_id = p_owner;
  perform public.refresh_discovery_listing(p_owner);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason)
  values ('operator', p_actor, p_owner, 'profile_unsuspended', p_reason);
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_set_plan(p_owner uuid, p_until date, p_amount_vnd bigint, p_reference text, p_reason text, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  v_start date;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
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

create function public.admin_close_report(p_report_id uuid, p_status text, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_target uuid;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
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

create function public.admin_export_owner_data(p_owner uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_result jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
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

-- ============================================================ grants (service_role only)
revoke all on function
  public.admin_set_feature_flag(text, boolean, text, uuid),
  public.admin_suspend_profile(uuid, text, uuid), public.admin_unsuspend_profile(uuid, text, uuid),
  public.admin_set_plan(uuid, date, bigint, text, text, uuid), public.admin_close_report(uuid, text, text, uuid),
  public.admin_export_owner_data(uuid, text, uuid)
from public, anon, authenticated;
grant execute on function
  public.admin_set_feature_flag(text, boolean, text, uuid),
  public.admin_suspend_profile(uuid, text, uuid), public.admin_unsuspend_profile(uuid, text, uuid),
  public.admin_set_plan(uuid, date, bigint, text, text, uuid), public.admin_close_report(uuid, text, text, uuid),
  public.admin_export_owner_data(uuid, text, uuid)
to service_role;
