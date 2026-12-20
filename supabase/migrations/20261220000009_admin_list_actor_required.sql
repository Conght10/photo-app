-- P6c backend (docs/28 §5.7, P28-35): admin_list_reports / admin_list_verifications bắt buộc p_actor (như 20261219000029).
-- Postgres không cho tham số sau tham số có default mà không có default, nên bỏ default của TOÀN BỘ tham số (drop rồi tạo lại).
-- Caller web (apps/web/src/ops/moderation-service.ts, verification-service.ts) đã truyền đủ mọi tham số, gồm p_actor.

drop function public.admin_list_reports(text, text, text, integer, integer, uuid);
drop function public.admin_list_verifications(text, text, integer, integer, uuid);

create function public.admin_list_reports(
  p_target_type text, p_status text, p_severity text, p_cursor integer, p_limit integer, p_actor uuid) returns jsonb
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

create function public.admin_list_verifications(
  p_status text, p_method text, p_cursor integer, p_limit integer, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_cursor, 0), 0);
  v_items jsonb;
begin
  perform public.internal_require_operator(p_actor);
  if p_status is null or p_status not in ('pending', 'needs_recheck', 'approved', 'rejected', 'revoked', 'expired', 'all')
     or (p_method is not null and p_method not in ('manual_id', 'ekyc')) then
    return public.rpc_error('VALIDATION');
  end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'verificationId', x.id, 'ownerId', x.owner_id, 'displayName', x.display_name, 'status', x.status,
           'method', x.method, 'submittedAt', x.submitted_at, 'transferClaimed', x.transfer_claimed_at is not null,
           'recheckDeadline', x.recheck_deadline, 'declaredName', x.declared_name))
         order by x.submitted_at, x.id), '[]'::jsonb)
    into v_items
    from (select v.*, p.display_name
            from public.photographer_verifications v join public.profiles p on p.id = v.owner_id
           where v.status <> 'draft' and (p_status = 'all' or v.status = p_status)
             and (p_method is null or v.method = p_method)
           order by v.submitted_at nulls last, v.id limit v_limit offset v_offset) x;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then v_offset + v_limit end);
end $$;

revoke all on function
  public.admin_list_reports(text, text, text, integer, integer, uuid),
  public.admin_list_verifications(text, text, integer, integer, uuid)
from public, anon, authenticated;
grant execute on function
  public.admin_list_reports(text, text, text, integer, integer, uuid),
  public.admin_list_verifications(text, text, integer, integer, uuid)
to service_role;
