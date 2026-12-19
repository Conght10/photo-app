-- Bước G — phần 2/3: RPC phía thợ + hook owner_update_bank (docs/28 §2.12, §5.4; BR-63, BR-64, X7, X8, X18).
-- Kết quả jsonb { ok } / { ok:false, error, ... }. Mọi hàm SECURITY DEFINER: search_path cố định, revoke rồi grant authenticated.

-- Số lần nộp trong 7 ngày (đếm `submitted_at`; huỷ draft không tính — X18).
create function public.internal_verification_submits_7d(p_owner uuid) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer from public.photographer_verifications
   where owner_id = p_owner and submitted_at > now() - interval '7 days'
$$;
revoke all on function public.internal_verification_submits_7d(uuid) from public, anon, authenticated, service_role;

create function public.owner_start_verification(p_method text default 'manual_id') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles%rowtype;
  o public.photographer_verifications%rowtype;
  v_id uuid;
  v_code text;
  v_exp timestamptz;
begin
  select * into p from public.profiles where id = v_uid;
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if p.status <> 'active' then return public.rpc_error('FORBIDDEN'); end if;
  if p_method is distinct from 'manual_id' then return public.rpc_error_detail('VALIDATION', 'METHOD_UNSUPPORTED'); end if;

  select * into o from public.photographer_verifications where owner_id = v_uid and status in ('draft', 'pending');
  if found then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_EXISTS', 'verificationId', o.id, 'status', o.status);
  end if;
  if p.bank_account_no is null or p.bank_bin is null or p.bank_account_name is null then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['BANK_SET']);
  end if;
  if public.internal_verification_submits_7d(v_uid) >= 3 then return public.rpc_error('LIMIT_REACHED'); end if;

  v_code := public.internal_verification_code();
  v_exp := now() + interval '24 hours';
  insert into public.photographer_verifications (owner_id, method, status, verification_code, code_expires_at)
  values (v_uid, 'manual_id', 'draft', v_code, v_exp) returning id into v_id;
  return jsonb_build_object('ok', true, 'verificationId', v_id, 'pathPrefix', v_uid::text || '/' || v_id::text || '/',
                            'verificationCode', v_code, 'codeExpiresAt', v_exp);
end $$;

create function public.owner_submit_verification(p_verification_id uuid, p_declared_name text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v public.photographer_verifications%rowtype;
  p public.profiles%rowtype;
  v_name text := nullif(btrim(p_declared_name), '');
  v_front text;
  v_selfie text;
  v_prefix text;
begin
  select * into v from public.photographer_verifications where id = p_verification_id and owner_id = v_uid for update;
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if v.status <> 'draft' then return public.rpc_error('INVALID_TRANSITION'); end if;
  select * into p from public.profiles where id = v_uid;
  if p.status <> 'active' then return public.rpc_error('FORBIDDEN'); end if;
  if char_length(v_name) > 80 then return public.rpc_error('VALIDATION'); end if;
  if v.code_expires_at is null or v.code_expires_at <= now() then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['CODE_EXPIRED']);
  end if;
  if p.bank_account_no is null then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['BANK_SET']);
  end if;
  if public.internal_verification_submits_7d(v_uid) >= 3 then return public.rpc_error('LIMIT_REACHED'); end if;

  v_prefix := v_uid::text || '/' || v.id::text || '/';
  select o.name into v_front from storage.objects o
   where o.bucket_id = 'verification-private' and o.name in (v_prefix || 'front.jpg', v_prefix || 'front.png') limit 1;
  select o.name into v_selfie from storage.objects o
   where o.bucket_id = 'verification-private' and o.name in (v_prefix || 'selfie.jpg', v_prefix || 'selfie.png') limit 1;
  if v_front is null or v_selfie is null then
    return public.rpc_error_detail('NOT_ELIGIBLE', null,
      array_remove(array[case when v_front is null then 'FILE_FRONT' end, case when v_selfie is null then 'FILE_SELFIE' end], null));
  end if;

  update public.photographer_verifications
     set status = 'pending', submitted_at = now(), declared_name = v_name, doc_front_path = v_front, selfie_path = v_selfie
   where id = v.id;
  return jsonb_build_object('ok', true);
end $$;

create function public.owner_get_verification() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v public.photographer_verifications%rowtype;
  v_open boolean;
  v_prefix text;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  -- Hồ sơ đang mở (draft/pending) ưu tiên, rồi mới nhất. `expired` do huỷ không phải "hồ sơ hiện tại".
  select * into v from public.photographer_verifications
   where owner_id = v_uid and status <> 'expired'
   order by (status in ('draft', 'pending')) desc, created_at desc limit 1;
  if not found then
    return jsonb_build_object('ok', true);
  end if;
  v_open := v.status in ('draft', 'pending') and v.code_expires_at > now();
  v_prefix := v_uid::text || '/' || v.id::text || '/';
  return jsonb_strip_nulls(jsonb_build_object('ok', true,
    'verificationId', v.id, 'status', v.status, 'rejectCode', v.reject_code,
    'submittedAt', v.submitted_at, 'reviewedAt', v.reviewed_at, 'recheckDeadline', v.recheck_deadline,
    'verificationCode', case when v_open then v.verification_code end,
    'codeExpiresAt', case when v_open then v.code_expires_at end,
    'transferClaimed', case when v.status in ('draft', 'pending') then v.transfer_claimed_at is not null end,
    'filesUploaded', case when v_open then jsonb_build_object(
      'front', exists (select 1 from storage.objects o where o.bucket_id = 'verification-private'
                         and o.name in (v_prefix || 'front.jpg', v_prefix || 'front.png')),
      'selfie', exists (select 1 from storage.objects o where o.bucket_id = 'verification-private'
                          and o.name in (v_prefix || 'selfie.jpg', v_prefix || 'selfie.png'))) end));
end $$;

create function public.owner_cancel_verification(p_verification_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v public.photographer_verifications%rowtype;
begin
  select * into v from public.photographer_verifications where id = p_verification_id and owner_id = v_uid for update;
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if v.status = 'expired' and v.submitted_at is null then return jsonb_build_object('ok', true); end if;
  if v.status <> 'draft' then return public.rpc_error('INVALID_TRANSITION'); end if;
  -- Tệp xoá bởi Edge media-gc qua system_purge_verification_files (files_purge_after = now()).
  update public.photographer_verifications
     set status = 'expired', files_purge_after = now(), verification_code = null, code_expires_at = null
   where id = v.id;
  return jsonb_build_object('ok', true);
end $$;

create function public.owner_mark_verification_transfer(p_verification_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v public.photographer_verifications%rowtype;
begin
  select * into v from public.photographer_verifications where id = p_verification_id and owner_id = v_uid for update;
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if v.status <> 'pending' then return public.rpc_error('INVALID_TRANSITION'); end if;
  if v.transfer_claimed_at is null then
    update public.photographer_verifications set transfer_claimed_at = now() where id = v.id;
    update public.moderation_items
       set flags = array_append(flags, 'TRANSFER_CLAIMED')
     where subject_type = 'verification' and subject_id = v.id and status <> 'decided'
       and not ('TRANSFER_CLAIMED' = any (flags));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ hook owner_update_bank (BR-63, BR-12)
-- Giữ nguyên thân hàm gốc (20261210000002); thêm: đổi TÊN chủ TK khi đang `approved` → `needs_recheck` (14 ngày, giữ huy hiệu);
-- đổi số TK/BIN (cùng tên) → bank_fingerprint cũ hết hiệu lực (null). Đổi nhỏ về chữ hoa/dấu không tính là đổi tên.
create or replace function public.owner_update_bank(p_bin text, p_account_no text, p_account_name text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_last_auth bigint;
  o public.profiles%rowtype;
begin
  select * into o from public.profiles where id = v_uid;
  if v_uid is null or not found then
    return public.rpc_error('NOT_FOUND');
  end if;

  select max((e ->> 'timestamp')::bigint) into v_last_auth
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) e;
  if v_last_auth is null or to_timestamp(v_last_auth) < now() - interval '10 minutes' then
    return public.rpc_error('REAUTH_REQUIRED');
  end if;

  begin
    update public.profiles
       set bank_bin = p_bin, bank_account_no = p_account_no, bank_account_name = p_account_name,
           bank_updated_at = now()
     where id = v_uid;
  exception when check_violation then
    return public.rpc_error('VALIDATION');
  end;

  if public.internal_norm_name(o.bank_account_name) is distinct from public.internal_norm_name(p_account_name) then
    update public.photographer_verifications
       set status = 'needs_recheck', recheck_deadline = now() + interval '14 days'
     where owner_id = v_uid and status = 'approved';
    if found then
      insert into public.audit_log (actor, subject_owner_id, action, data)
      values ('system', v_uid, 'verification_needs_recheck', '{}'::jsonb);
    end if;
  elsif o.bank_bin is distinct from p_bin or o.bank_account_no is distinct from p_account_no then
    update public.photographer_verifications set bank_fingerprint = null
     where owner_id = v_uid and status in ('approved', 'needs_recheck');
  end if;

  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'bank_changed',
          jsonb_build_object('bankBin', p_bin, 'accountLast4', right(p_account_no, 4)));
  insert into public.notifications_outbox (user_id, kind, payload)
  values (v_uid, 'bank_changed', jsonb_build_object('accountLast4', right(p_account_no, 4)));
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ grants
revoke all on function
  public.owner_start_verification(text), public.owner_submit_verification(uuid, text),
  public.owner_get_verification(), public.owner_cancel_verification(uuid),
  public.owner_mark_verification_transfer(uuid)
from public, anon, authenticated;
grant execute on function
  public.owner_start_verification(text), public.owner_submit_verification(uuid, text),
  public.owner_get_verification(), public.owner_cancel_verification(uuid),
  public.owner_mark_verification_transfer(uuid)
to authenticated;
