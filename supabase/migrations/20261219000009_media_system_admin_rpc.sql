-- Bước C — phần 4/5: RPC hệ thống (Edge media-process / media-gc) và vận hành `admin_*` (docs/28 §5.6, §5.7).
-- service_role only. admin_* bắt buộc p_actor ∈ operators còn hiệu lực (lỗi OPERATOR_REQUIRED, 42501) và p_reason ≥ 5 ký tự
-- (REASON_REQUIRED, 22023); mọi thay đổi ghi audit_log(actor='operator', actor_id=p_actor).

alter table public.portfolio_media add column files_purged_at timestamptz;

-- ============================================================ hàng đợi xử lý: claim / complete
-- Thuê 3 phút bằng next_attempt_at, tối đa 3 lần; hết lần mà chưa xong → rejected PROCESS_FAILED.
create function public.system_claim_media_jobs(p_limit integer default 5) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rows jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 20 then
    raise exception 'invalid limit';
  end if;
  update public.portfolio_media
     set status = 'rejected', reject_code = 'PROCESS_FAILED', reviewed_at = now()
   where status = 'processing' and process_attempts >= 3 and next_attempt_at <= now();

  with due as (
    select m.id from public.portfolio_media m
     where m.status = 'processing' and m.next_attempt_at <= now() and m.process_attempts < 3
     order by m.next_attempt_at, m.created_at
     limit p_limit for update skip locked
  ), leased as (
    update public.portfolio_media m
       set process_attempts = m.process_attempts + 1, next_attempt_at = now() + interval '3 minutes'
      from due where m.id = due.id
    returning m.id, m.owner_id, m.kind, m.mime, m.bytes, m.content_sha256, m.original_path, m.width, m.height, m.process_attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id, 'ownerId', l.owner_id, 'kind', l.kind, 'mime', l.mime, 'bytes', l.bytes,
           'sha256', l.content_sha256, 'originalPath', l.original_path,
           'declaredWidth', l.width, 'declaredHeight', l.height, 'attempts', l.process_attempts)
         order by l.id), '[]'::jsonb)
    into v_rows from leased l;
  return v_rows;
end $$;

-- p_results: [{ id, ok:true, width, height, phash (chuỗi số nguyên 64-bit có dấu), blurhash, originalDeleted }
--           | { id, ok:false, error, originalDeleted? }]. Mã lỗi lọc [A-Za-z0-9_]. Lỗi kỹ thuật cuối cùng → rejected + reject_code
-- (không phải quyết định kiểm duyệt, không khiếu nại được); PROCESS_FAILED/lạ → thử lại, hết 3 lần → rejected.
create function public.system_complete_media_job(p_results jsonb) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r jsonb;
  n integer := 0;
  v_id uuid;
  v_error text;
  v_w integer;
  v_h integer;
  v_phash bigint;
  v_blur text;
  m public.portfolio_media%rowtype;
begin
  if p_results is null or jsonb_typeof(p_results) <> 'array' then
    raise exception 'invalid input';
  end if;
  for r in select * from jsonb_array_elements(p_results) loop
    begin
      v_id := (r ->> 'id')::uuid;
    exception when others then
      continue;
    end;
    select * into m from public.portfolio_media where id = v_id and status = 'processing' for update;
    if not found then continue; end if;

    if coalesce((r ->> 'ok')::boolean, false) then
      v_w := (r ->> 'width')::integer;
      v_h := (r ->> 'height')::integer;
      v_blur := r ->> 'blurhash';
      v_phash := case when (r ->> 'phash') ~ '^-?[0-9]{1,19}$' then (r ->> 'phash')::bigint end;
      if v_w is null or v_h is null or v_w not between 1 and 32767 or v_h not between 1 and 32767
         or v_blur is null or char_length(v_blur) > 40 or v_phash is null then
        raise exception 'invalid result';
      end if;
      update public.portfolio_media
         set status = 'pending_review', width = v_w, height = v_h, phash = v_phash, blurhash = v_blur,
             original_path = case when coalesce((r ->> 'originalDeleted')::boolean, false) then null else original_path end,
             reject_code = null
       where id = m.id;
    else
      v_error := left(regexp_replace(coalesce(r ->> 'error', 'PROCESS_FAILED'), '[^A-Za-z0-9_]', '', 'g'), 40);
      if v_error in ('NOT_IMAGE', 'TOO_LARGE', 'TOO_SMALL', 'ANIMATED', 'HASH_MISMATCH') then
        update public.portfolio_media
           set status = 'rejected', reject_code = v_error, reviewed_at = now(),
               original_path = case when coalesce((r ->> 'originalDeleted')::boolean, false) then null else original_path end
         where id = m.id;
      elsif m.process_attempts >= 3 then
        update public.portfolio_media set status = 'rejected', reject_code = 'PROCESS_FAILED', reviewed_at = now() where id = m.id;
      else
        update public.portfolio_media set next_attempt_at = now() + make_interval(mins => m.process_attempts * m.process_attempts)
         where id = m.id;
      end if;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ============================================================ dọn tệp (docs/28 §3.7) — Edge media-gc xoá qua Storage API, rồi báo lại
-- Gồm: bản gốc còn sót > 24 giờ; thư mục derived của ảnh approved > 7 ngày, rejected > 30 ngày (không còn khiếu nại mở),
-- thư mục của ảnh removed; hàng `uploading` > 24 giờ (mồ côi → removed); tệp bằng chứng khiếu nại đã quyết > 30 ngày.
create function public.system_list_media_gc(p_limit integer default 200) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_originals jsonb;
  v_folders jsonb;
  v_evidence jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'invalid limit';
  end if;
  update public.portfolio_media set status = 'removed', removed_at = now()
   where status = 'uploading' and created_at < now() - interval '24 hours';

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.original_path)), '[]'::jsonb) into v_originals
    from (select id, original_path from public.portfolio_media
           where original_path is not null and status not in ('uploading', 'processing')
             and coalesce(reviewed_at, removed_at, created_at) < now() - interval '24 hours'
           order by created_at limit p_limit) x;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'prefix', x.prefix)), '[]'::jsonb) into v_folders
    from (select m.id,
                 case when m.status = 'removed' then m.owner_id::text || '/' || m.id::text || '/'
                      else m.owner_id::text || '/' || m.id::text || '/derived/' end as prefix
            from public.portfolio_media m
           where m.files_purged_at is null and m.status in ('approved', 'rejected', 'removed')
             and (   (m.status = 'approved' and m.reviewed_at < now() - interval '7 days')
                  or (m.status = 'rejected' and m.reviewed_at < now() - interval '30 days'
                      and not exists (select 1 from public.moderation_appeals a where a.media_id = m.id and a.status = 'open'))
                  or (m.status = 'removed' and m.removed_at < now() - interval '1 hour'))
           order by m.created_at limit p_limit) x;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.evidence_path)), '[]'::jsonb) into v_evidence
    from (select id, evidence_path from public.moderation_appeals
           where evidence_path is not null and status <> 'open' and decided_at < now() - interval '30 days'
           order by id limit p_limit) x;

  return jsonb_build_object('originals', v_originals, 'folders', v_folders, 'evidence', v_evidence);
end $$;

-- p_done: { originals:[uuid], folders:[uuid], evidence:[bigint] } — các mục đã xoá thành công.
create function public.system_complete_media_gc(p_done jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a integer; b integer; c integer;
begin
  if p_done is null or jsonb_typeof(p_done) <> 'object' then
    raise exception 'invalid input';
  end if;
  update public.portfolio_media set original_path = null
   where id in (select (jsonb_array_elements_text(coalesce(p_done -> 'originals', '[]'::jsonb)))::uuid);
  get diagnostics a = row_count;
  update public.portfolio_media set files_purged_at = now(), original_path = null
   where id in (select (jsonb_array_elements_text(coalesce(p_done -> 'folders', '[]'::jsonb)))::uuid);
  get diagnostics b = row_count;
  update public.moderation_appeals set evidence_path = null
   where id in (select (jsonb_array_elements_text(coalesce(p_done -> 'evidence', '[]'::jsonb)))::bigint);
  get diagnostics c = row_count;
  return jsonb_build_object('originals', a, 'folders', b, 'evidence', c);
end $$;

-- system_purge: thêm dọn moderation_items đã quyết > 90 ngày (docs/28 §5.6). Giữ nguyên các khoá cũ.
create or replace function public.system_purge() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rate integer;
  v_outbox integer;
  v_slugs integer;
  v_mod integer;
begin
  delete from public.rate_limits where window_start < now() - interval '24 hours';
  get diagnostics v_rate = row_count;
  delete from public.notifications_outbox where created_at < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  delete from public.slug_history where released_at < now() - interval '90 days';
  get diagnostics v_slugs = row_count;
  delete from public.moderation_items where status = 'decided' and decided_at < now() - interval '90 days';
  get diagnostics v_mod = row_count;
  return jsonb_build_object('rateLimits', v_rate, 'outbox', v_outbox, 'slugHistory', v_slugs, 'moderationItems', v_mod);
end $$;

-- ============================================================ nội bộ: duyệt ảnh (dùng chung decide / batch / appeal)
-- p_from = 'pending_review' (duyệt) hoặc 'rejected' (khiếu nại thắng). Không raise cho lỗi nghiệp vụ.
create function public.internal_approve_media(p_media_id uuid, p_actor uuid, p_from text, p_reason text, p_reason_code text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.portfolio_media%rowtype;
  v_item bigint;
  v_old uuid;
begin
  select * into m from public.portfolio_media where id = p_media_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if m.status <> p_from then return public.rpc_error('INVALID_TRANSITION'); end if;
  if (select count(*) from storage.objects o
       where o.bucket_id = 'portfolio-public'
         and o.name in (m.id::text || '/w480.webp', m.id::text || '/w1080.webp', m.id::text || '/w1920.webp')) <> 3 then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['PUBLIC_COPY_MISSING']);
  end if;

  if m.kind = 'avatar' then
    -- ảnh avatar cũ → removed trong cùng transaction (không có khoảng trống), rồi con trỏ + avatar_url suy diễn
    for v_old in select id from public.portfolio_media
                  where owner_id = m.owner_id and kind = 'avatar' and status = 'approved' and id <> m.id loop
      update public.portfolio_media set status = 'removed', removed_at = now() where id = v_old;
    end loop;
  end if;
  update public.portfolio_media
     set status = 'approved', reviewed_at = now(), reviewed_by = p_actor, reject_code = null
   where id = m.id;
  if m.kind = 'avatar' then
    update public.photographer_public set avatar_media_id = m.id where owner_id = m.owner_id;
    update public.profiles set avatar_url = m.id::text || '/w480.webp' where id = m.owner_id;
  end if;

  select id into v_item from public.moderation_items
   where subject_type = 'media' and subject_id = m.id and status <> 'decided';
  if v_item is not null then
    update public.moderation_items set status = 'decided', decided_at = now() where id = v_item;
  end if;
  insert into public.moderation_decisions (item_id, subject_type, subject_id, decision, reason_code, note, decided_by)
  values (v_item, 'media', m.id, 'approve', p_reason_code, left(p_reason, 500), p_actor);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, m.owner_id, 'media_approved', p_reason, jsonb_build_object('mediaId', m.id));
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  values (m.owner_id, 'media_decision',
          'media_decision:' || m.owner_id::text || ':approved:' || (extract(epoch from now())::bigint / 600)::text,
          jsonb_build_object('result', 'approved'))
  on conflict (dedupe_key) do nothing;
  perform public.refresh_discovery_listing(m.owner_id);
  return jsonb_build_object('ok', true, 'status', 'approved');
end $$;
revoke all on function public.internal_approve_media(uuid, uuid, text, text, text) from public, anon, authenticated, service_role;

-- Ảnh đang được người khác nhận (còn trong thời hạn thuê 15 phút) thì không quyết thay.
create function public.internal_item_locked_by_other(p_subject_type text, p_subject_id uuid, p_subject_num bigint, p_actor uuid)
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.moderation_items i
                  where i.subject_type = p_subject_type and i.subject_id is not distinct from p_subject_id
                    and i.subject_num is not distinct from p_subject_num and i.status = 'claimed'
                    and i.claimed_by is distinct from p_actor and i.claimed_at > now() - interval '15 minutes')
$$;
revoke all on function public.internal_item_locked_by_other(text, uuid, bigint, uuid) from public, anon, authenticated, service_role;

-- ============================================================ admin: hàng chờ
-- p_cursor: số thứ tự bắt đầu (opaque, trả lại ở nextCursor). Không trả ảnh — route ký URL từ ownerId/mediaId.
create function public.admin_list_moderation_queue(
  p_type text default 'media', p_status text default 'pending', p_only_unflagged boolean default false,
  p_cursor integer default 0, p_limit integer default 20, p_actor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_cursor, 0), 0);
  v_items jsonb;
begin
  perform public.internal_require_operator(p_actor);
  if p_type not in ('media', 'verification', 'report', 'appeal') or p_status not in ('pending', 'claimed', 'decided', 'open') then
    return public.rpc_error('VALIDATION');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'itemId', i.id, 'subjectType', i.subject_type, 'subjectId', i.subject_id, 'subjectNum', i.subject_num,
           'ownerId', i.owner_id, 'priority', i.priority, 'flags', to_jsonb(i.flags), 'status', i.status,
           'claimedBy', i.claimed_by, 'claimedAt', i.claimed_at, 'createdAt', i.created_at,
           'media', case when m.id is not null then jsonb_build_object(
              'kind', m.kind, 'categoryId', m.category_id, 'width', m.width, 'height', m.height,
              'hasPeople', m.has_people, 'blurhash', m.blurhash, 'status', m.status) end)
         order by i.priority desc, i.created_at, i.id), '[]'::jsonb)
    into v_items
    from (select * from public.moderation_items i0
           where i0.subject_type = p_type
             and ((p_status = 'open' and i0.status <> 'decided') or i0.status = p_status)
             and (not coalesce(p_only_unflagged, false)
                  or not (i0.flags && array['HAS_PEOPLE', 'DUP_OTHER_OWNER', 'TRANSFER_CLAIMED']))
           order by i0.priority desc, i0.created_at, i0.id
           limit v_limit offset v_offset) i
    left join public.portfolio_media m on i.subject_type = 'media' and m.id = i.subject_id;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then v_offset + v_limit end);
end $$;

create function public.admin_claim_moderation_item(p_item_id bigint, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  i public.moderation_items%rowtype;
begin
  perform public.internal_require_operator(p_actor);
  select * into i from public.moderation_items where id = p_item_id for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if i.status = 'decided' then return public.rpc_error('INVALID_TRANSITION'); end if;
  if i.status = 'claimed' and i.claimed_by <> p_actor and i.claimed_at > now() - interval '15 minutes' then
    return public.rpc_error_detail('INVALID_TRANSITION', 'CLAIMED_BY_OTHER');
  end if;
  update public.moderation_items set status = 'claimed', claimed_by = p_actor, claimed_at = now() where id = i.id;
  return jsonb_build_object('ok', true, 'itemId', i.id);
end $$;

-- ============================================================ admin: quyết định ảnh
-- Tham số p_reason (bắt buộc, ≥ 5 ký tự) là lý do vận hành ghi audit_log; p_reason_code là mã cố định (P01..P09 khi reject);
-- p_note (≤ 200) là ghi chú nội bộ, không ra cho thợ. Thêm so với §5.7: p_reason ở cuối, vì §5.7 yêu cầu chung có lý do.
create function public.admin_decide_media(
  p_media_id uuid, p_decision text, p_reason_code text, p_note text, p_actor uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.portfolio_media%rowtype;
  v_item bigint;
  v_note text := nullif(btrim(p_note), '');
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_decision is null or p_decision not in ('approve', 'reject', 'hide', 'restore')
     or char_length(v_note) > 200 then
    return public.rpc_error('VALIDATION');
  end if;
  select * into m from public.portfolio_media where id = p_media_id for update;
  if not found or m.status = 'removed' then return public.rpc_error('NOT_FOUND'); end if;

  if p_decision in ('approve', 'reject')
     and public.internal_item_locked_by_other('media', m.id, null, p_actor) then
    return public.rpc_error_detail('INVALID_TRANSITION', 'CLAIMED_BY_OTHER');
  end if;

  if p_decision = 'approve' then
    return public.internal_approve_media(m.id, p_actor, 'pending_review', p_reason, p_reason_code);
  end if;

  if p_decision = 'reject' then
    if m.status <> 'pending_review' then return public.rpc_error('INVALID_TRANSITION'); end if;
    if p_reason_code is null or p_reason_code !~ '^P0[1-9]$' or (p_reason_code = 'P09' and v_note is null) then
      return public.rpc_error('VALIDATION');
    end if;
    update public.portfolio_media set status = 'rejected', reject_code = p_reason_code, reviewed_at = now(), reviewed_by = p_actor
     where id = m.id;
    select id into v_item from public.moderation_items where subject_type = 'media' and subject_id = m.id and status <> 'decided';
    update public.moderation_items set status = 'decided', decided_at = now() where id = v_item;
    insert into public.moderation_decisions (item_id, subject_type, subject_id, decision, reason_code, note, decided_by)
    values (v_item, 'media', m.id, 'reject', p_reason_code, v_note, p_actor);
    insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
    values ('operator', p_actor, m.owner_id, 'media_rejected', p_reason,
            jsonb_build_object('mediaId', m.id, 'reasonCode', p_reason_code));
    insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
    values (m.owner_id, 'media_decision',
            'media_decision:' || m.owner_id::text || ':rejected:' || (extract(epoch from now())::bigint / 600)::text,
            jsonb_build_object('result', 'rejected'))
    on conflict (dedupe_key) do nothing;
    perform public.refresh_discovery_listing(m.owner_id);
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;

  -- hide / restore: chỉ ảnh đang approved; status giữ nguyên (X19)
  if m.status <> 'approved' then return public.rpc_error('INVALID_TRANSITION'); end if;
  if p_reason_code is null or p_reason_code !~ '^[A-Za-z0-9_]{1,40}$' then return public.rpc_error('VALIDATION'); end if;
  if p_decision = 'hide' then
    update public.portfolio_media set hidden_by_operator = true where id = m.id;
    insert into public.moderation_actions (level, kind, subject_type, subject_id, owner_id, reason_code, created_by)
    values (1, 'hide_content', 'media', m.id, m.owner_id, p_reason_code, p_actor);
  else
    if not m.hidden_by_operator then return public.rpc_error('INVALID_TRANSITION'); end if;
    update public.portfolio_media set hidden_by_operator = false where id = m.id;
    update public.moderation_actions set active = false, revoked_at = now(), revoked_by = p_actor
     where subject_type = 'media' and subject_id = m.id and kind = 'hide_content' and active;
  end if;
  insert into public.moderation_decisions (subject_type, subject_id, decision, reason_code, note, decided_by)
  values ('media', m.id, p_decision, p_reason_code, v_note, p_actor);
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, reason, data)
  values ('operator', p_actor, m.owner_id, case p_decision when 'hide' then 'media_hidden' else 'media_restored' end, p_reason,
          jsonb_build_object('mediaId', m.id, 'reasonCode', p_reason_code));
  perform public.refresh_discovery_listing(m.owner_id);
  return jsonb_build_object('ok', true, 'status', m.status);
end $$;

-- X25: duyệt hàng loạt (chỉ approve, ≤ 50). Ảnh có cờ HAS_PEOPLE/DUP_OTHER_OWNER bị bỏ qua; lỗi một phần tử không huỷ các phần tử khác.
create function public.admin_decide_media_batch(p_items jsonb, p_decision text, p_actor uuid, p_reason text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e jsonb;
  v_id uuid;
  v_res jsonb;
  v_out jsonb := '[]'::jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_decision is distinct from 'approve' or p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) > 50 then
    return public.rpc_error('VALIDATION');
  end if;
  for e in select * from jsonb_array_elements(p_items) loop
    begin
      v_id := (e ->> 'mediaId')::uuid;
      if exists (select 1 from public.moderation_items i
                  where i.subject_type = 'media' and i.subject_id = v_id and i.status <> 'decided'
                    and i.flags && array['HAS_PEOPLE', 'DUP_OTHER_OWNER']) then
        v_res := public.rpc_error_detail('NOT_ELIGIBLE', null, array['FLAGGED']);
      elsif public.internal_item_locked_by_other('media', v_id, null, p_actor) then
        v_res := public.rpc_error_detail('INVALID_TRANSITION', 'CLAIMED_BY_OTHER');
      else
        v_res := public.internal_approve_media(v_id, p_actor, 'pending_review', p_reason, null);
      end if;
    exception when others then
      v_res := public.rpc_error('INTERNAL');
    end;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'mediaId', e ->> 'mediaId', 'ok', coalesce((v_res ->> 'ok')::boolean, false), 'error', v_res ->> 'error')));
  end loop;
  return jsonb_build_object('ok', true, 'results', v_out);
end $$;

-- ============================================================ admin: khiếu nại (BR-59/72)
create function public.admin_list_appeals(p_status text default 'open', p_cursor integer default 0, p_limit integer default 20,
                                          p_actor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_cursor, 0), 0);
  v_items jsonb;
begin
  perform public.internal_require_operator(p_actor);
  if p_status not in ('open', 'upheld', 'rejected', 'all') then return public.rpc_error('VALIDATION'); end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'appealId', a.id, 'subjectType', a.subject_type, 'mediaId', a.media_id, 'actionId', a.action_id,
           'appellantId', a.appellant_id, 'body', a.body, 'evidencePath', a.evidence_path, 'status', a.status,
           'createdAt', a.created_at, 'decidedAt', a.decided_at,
           'rejectCode', m.reject_code, 'originalDecidedBy', coalesce(m.reviewed_by, x.created_by),
           'originalDecidedAt', coalesce(m.reviewed_at, x.created_at)))
         order by a.created_at, a.id), '[]'::jsonb)
    into v_items
    from (select * from public.moderation_appeals a0 where p_status = 'all' or a0.status = p_status
           order by a0.created_at, a0.id limit v_limit offset v_offset) a
    left join public.portfolio_media m on m.id = a.media_id
    left join public.moderation_actions x on x.id = a.action_id;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then v_offset + v_limit end);
end $$;

-- upheld: ảnh về approved (cùng điều kiện admin_decide_media(approve), kể cả đủ 3 cỡ ở bucket công khai) hoặc thu hồi bậc xử lý.
-- Cùng người quyết định gốc trong 24 giờ → FORBIDDEN (SAME_REVIEWER_TOO_SOON) trừ khi p_force_same_actor.
create function public.admin_decide_appeal(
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
      update public.moderation_actions set active = false, revoked_at = now(), revoked_by = p_actor where id = x.id and active;
      if x.kind = 'hide_content' and x.subject_type = 'media' then
        update public.portfolio_media set hidden_by_operator = false where id = x.subject_id;
      end if;
      insert into public.moderation_decisions (subject_type, subject_id, decision, reason_code, note, decided_by)
      values ('appeal', x.subject_id, 'revoke', p_reason_code, left(p_reason, 500), p_actor);
      if x.owner_id is not null then perform public.refresh_discovery_listing(x.owner_id); end if;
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
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  values (a.appellant_id, 'appeal_decided', 'appeal_decided:' || a.id::text, jsonb_build_object('result', p_decision))
  on conflict (dedupe_key) do nothing;
  return jsonb_build_object('ok', true, 'status', p_decision);
end $$;

-- ============================================================ grants (service_role only)
revoke all on function
  public.system_claim_media_jobs(integer), public.system_complete_media_job(jsonb),
  public.system_list_media_gc(integer), public.system_complete_media_gc(jsonb),
  public.admin_list_moderation_queue(text, text, boolean, integer, integer, uuid),
  public.admin_claim_moderation_item(bigint, uuid),
  public.admin_decide_media(uuid, text, text, text, uuid, text),
  public.admin_decide_media_batch(jsonb, text, uuid, text),
  public.admin_list_appeals(text, integer, integer, uuid),
  public.admin_decide_appeal(bigint, text, text, text, uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.system_claim_media_jobs(integer), public.system_complete_media_job(jsonb),
  public.system_list_media_gc(integer), public.system_complete_media_gc(jsonb),
  public.admin_list_moderation_queue(text, text, boolean, integer, integer, uuid),
  public.admin_claim_moderation_item(bigint, uuid),
  public.admin_decide_media(uuid, text, text, text, uuid, text),
  public.admin_decide_media_batch(jsonb, text, uuid, text),
  public.admin_list_appeals(text, integer, integer, uuid),
  public.admin_decide_appeal(bigint, text, text, text, uuid, boolean)
to service_role;
