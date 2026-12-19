-- Bước G — phần 3/3: RPC vận hành + job (docs/28 §5.6, §5.7; BR-63, X18; P28-35, P28-49, P28-57).
-- admin_*: chỉ service_role, bắt buộc p_reason + p_actor (operators còn hiệu lực), ghi audit_log(actor='operator').

-- P4 (TODO(G)): bỏ guard to_regclass; giữ tên cột owner_id, status in ('approved','needs_recheck').
create or replace function public.internal_photographer_verified(p_owner uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.photographer_verifications
                  where owner_id = p_owner and status in ('approved', 'needs_recheck'))
$$;

create function public.admin_list_verifications(
  p_status text default 'pending', p_method text default null, p_cursor integer default 0, p_limit integer default 20,
  p_actor uuid default null) returns jsonb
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

-- Trả đường dẫn tệp cho route ký URL 5 phút; mỗi lần ghi audit (không ghi đường dẫn).
create function public.admin_issue_verification_url(p_verification_id uuid, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.photographer_verifications%rowtype;
begin
  perform public.internal_require_operator(p_actor);
  select * into v from public.photographer_verifications where id = p_verification_id and status <> 'draft';
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if v.files_purged_at is not null or v.doc_front_path is null or v.selfie_path is null then
    return public.rpc_error_detail('NOT_FOUND', 'FILES_PURGED');
  end if;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('operator', p_actor, v.owner_id, 'verification_file_viewed', jsonb_build_object('verificationId', v.id));
  return jsonb_build_object('ok', true, 'frontPath', v.doc_front_path, 'selfiePath', v.selfie_path,
                            'verificationCode', v.verification_code);
end $$;

create function public.admin_decide_verification(
  p_verification_id uuid, p_decision text, p_reject_code text, p_name_matches_bank boolean, p_verified_name text,
  p_bank_check jsonb, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.photographer_verifications%rowtype;
  p public.profiles%rowtype;
  v_name text := public.internal_norm_name(p_verified_name);
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_decision is null or p_decision not in ('approve', 'reject') then return public.rpc_error('VALIDATION'); end if;
  select * into v from public.photographer_verifications where id = p_verification_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if v.status <> 'pending' then return public.rpc_error('INVALID_TRANSITION'); end if;   -- ALREADY_DECIDED
  select * into p from public.profiles where id = v.owner_id;

  if p_decision = 'approve' then
    -- BR-63: chỉ approve khi cả giấy tờ và chuyển thử đạt (tên chủ TK khớp).
    if p_name_matches_bank is distinct from true or v_name = '' or char_length(v_name) > 80
       or p.bank_account_no is null or p.bank_bin is null
       or (p_bank_check is not null and jsonb_typeof(p_bank_check) <> 'object') then
      return public.rpc_error('VALIDATION');
    end if;
    -- hồ sơ approved/needs_recheck cũ của chính thợ được thay thế (tránh đụng unique bank_fingerprint)
    begin
      update public.photographer_verifications
         set status = 'expired', files_purge_after = coalesce(files_purge_after, now() + interval '30 days')
       where owner_id = v.owner_id and status in ('approved', 'needs_recheck') and id <> v.id;
      update public.photographer_verifications
         set status = 'approved', reviewed_at = now(), reviewed_by = p_actor, name_matches_bank = true,
             verified_name_norm = v_name,
             bank_check = case when p_bank_check is null then null
                               else jsonb_build_object('last4', right(p.bank_account_no, 4),
                                                       'payerName', left(p_bank_check ->> 'payerName', 80),
                                                       'at', coalesce(p_bank_check ->> 'at', now()::text)) end,
             bank_fingerprint = public.internal_bank_fingerprint(p.bank_bin, p.bank_account_no),
             recheck_deadline = null, reject_code = null, verification_code = null, code_expires_at = null,
             files_purge_after = now() + interval '30 days'
       where id = v.id;
    exception when unique_violation then
      return public.rpc_error('ALREADY_EXISTS');
    end;
    update public.photographer_public set verified_at = now() where owner_id = v.owner_id;
  else
    if p_reject_code is null or p_reject_code !~ '^[A-Za-z0-9_]{1,40}$' then return public.rpc_error('VALIDATION'); end if;
    update public.photographer_verifications
       set status = 'rejected', reviewed_at = now(), reviewed_by = p_actor, reject_code = p_reject_code,
           name_matches_bank = p_name_matches_bank, verification_code = null, code_expires_at = null,
           files_purge_after = now() + interval '30 days'
     where id = v.id;
  end if;

  update public.moderation_items set status = 'decided', decided_at = now()
   where subject_type = 'verification' and subject_id = v.id and status <> 'decided';
  insert into public.moderation_decisions (item_id, subject_type, subject_id, decision, reason_code, note, decided_by)
  values ((select max(id) from public.moderation_items where subject_type = 'verification' and subject_id = v.id),
          'verification', v.id, p_decision, case when p_decision = 'reject' then p_reject_code end,
          left(p_reason, 500), p_actor);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, v.owner_id, case when p_decision = 'approve' then 'verification_approved' else 'verification_rejected' end,
          p_reason, jsonb_build_object('verificationId', v.id, 'rejectCode', p_reject_code));
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  values (v.owner_id, 'verification_decided', 'verification_decided:' || v.id::text,
          jsonb_build_object('result', case when p_decision = 'approve' then 'approved' else 'rejected' end))
  on conflict (dedupe_key) do nothing;
  perform public.refresh_discovery_listing(v.owner_id);
  return jsonb_build_object('ok', true, 'status', case when p_decision = 'approve' then 'approved' else 'rejected' end);
end $$;

create function public.admin_revoke_verification(p_owner uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  update public.photographer_verifications
     set status = 'revoked', reviewed_at = now(), reviewed_by = p_actor, recheck_deadline = null
   where owner_id = p_owner and status in ('approved', 'needs_recheck')
  returning id into v_id;
  if v_id is null then return public.rpc_error('NOT_FOUND'); end if;
  update public.photographer_public set verified_at = null where owner_id = p_owner;
  insert into public.moderation_decisions (subject_type, subject_id, decision, note, decided_by)
  values ('verification', v_id, 'revoke', left(p_reason, 500), p_actor);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, p_owner, 'verification_revoked', p_reason, jsonb_build_object('verificationId', v_id));
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  values (p_owner, 'verification_decided', 'verification_decided:' || v_id::text || ':revoked', jsonb_build_object('result', 'revoked'))
  on conflict (dedupe_key) do nothing;
  perform public.refresh_discovery_listing(p_owner);
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ job
-- BR-63: needs_recheck quá hạn → revoked, hạ huy hiệu + listing, báo thợ.
create function public.system_expire_verification_rechecks() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id, owner_id from public.photographer_verifications
            where status = 'needs_recheck' and recheck_deadline < now() for update skip locked
  loop
    update public.photographer_verifications set status = 'revoked', reviewed_at = now() where id = r.id;
    update public.photographer_public set verified_at = null where owner_id = r.owner_id;
    insert into public.audit_log (actor, subject_owner_id, action, data)
    values ('system', r.owner_id, 'verification_revoked', jsonb_build_object('verificationId', r.id, 'cause', 'recheck_expired'));
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (r.owner_id, 'verification_decided', 'verification_decided:' || r.id::text || ':revoked',
            jsonb_build_object('result', 'revoked'))
    on conflict (dedupe_key) do nothing;
    perform public.refresh_discovery_listing(r.owner_id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Cron/Edge media-gc: (1) draft quá 7 ngày → expired + đến hạn xoá tệp; (2) p_done = các hồ sơ đã xoá tệp xong → ghi
-- files_purged_at và bỏ đường dẫn; (3) trả danh sách thư mục cần xoá. SQL không xoá storage.objects trực tiếp (§3.7).
create function public.system_purge_verification_files(p_done uuid[] default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_expired integer;
  v_folders jsonb;
begin
  update public.photographer_verifications
     set status = 'expired', files_purge_after = now(), verification_code = null, code_expires_at = null
   where status = 'draft' and created_at < now() - interval '7 days';
  get diagnostics v_expired = row_count;
  if p_done is not null and cardinality(p_done) > 0 then
    update public.photographer_verifications
       set files_purged_at = now(), doc_front_path = null, selfie_path = null
     where id = any (p_done) and files_purge_after <= now() and files_purged_at is null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'prefix', x.owner_id::text || '/' || x.id::text || '/')), '[]'::jsonb)
    into v_folders
    from (select id, owner_id from public.photographer_verifications
           where files_purge_after <= now() and files_purged_at is null order by files_purge_after limit 200) x;
  return jsonb_build_object('expired', v_expired, 'folders', v_folders);
end $$;

-- ============================================================ grants + cron
revoke all on function
  public.admin_list_verifications(text, text, integer, integer, uuid),
  public.admin_issue_verification_url(uuid, uuid),
  public.admin_decide_verification(uuid, text, text, boolean, text, jsonb, text, uuid),
  public.admin_revoke_verification(uuid, text, uuid),
  public.system_expire_verification_rechecks(), public.system_purge_verification_files(uuid[])
from public, anon, authenticated;
grant execute on function
  public.admin_list_verifications(text, text, integer, integer, uuid),
  public.admin_issue_verification_url(uuid, uuid),
  public.admin_decide_verification(uuid, text, text, boolean, text, jsonb, text, uuid),
  public.admin_revoke_verification(uuid, text, uuid),
  public.system_expire_verification_rechecks(), public.system_purge_verification_files(uuid[])
to service_role;

select cron.schedule('shotbook-verification-recheck', '10 20 * * *', $$select public.system_expire_verification_rechecks()$$);
select cron.schedule('shotbook-verification-purge', '20 20 * * *', $$select public.system_purge_verification_files()$$);
