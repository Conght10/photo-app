-- Bước C — phần 3/5: RPC phía thợ (docs/28 §5.4). Kết quả jsonb { ok } / { ok:false, error, detail?, codes? }.
-- Mọi hàm SECURITY DEFINER: search_path cố định, revoke mọi role rồi grant authenticated.

-- Lỗi kèm chi tiết (mã cố định, không PII): detail theo §5.1 (FEATURE_DISABLED, FILE_TYPE, ...), codes cho NOT_ELIGIBLE.
create function public.rpc_error_detail(p_code text, p_detail text default null, p_codes text[] default null) returns jsonb
language sql immutable set search_path = pg_catalog as $$
  select jsonb_strip_nulls(jsonb_build_object('ok', false, 'error', p_code, 'detail', p_detail, 'codes', to_jsonb(p_codes)))
$$;
revoke all on function public.rpc_error_detail(text, text, text[]) from public, anon, authenticated, service_role;

-- Văn bản tự do ngắn của thợ: không URL/SĐT/@ (kênh liên hệ ngoài app) — cùng bộ lọc cấu trúc với packages.extras.
create function public.internal_text_rejected(p_text text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select p_text ~* '(https?://|www\.|\.(com|vn|net|me)\y)' or p_text ~ '\d[\d .-]{7,}\d' or p_text ~ '@'
$$;
revoke all on function public.internal_text_rejected(text) from public, anon, authenticated, service_role;

-- ============================================================ hồ sơ công khai
create function public.owner_update_public_profile(p_tagline text, p_style_slugs text[], p_years_experience smallint)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_tagline text := nullif(btrim(p_tagline), '');
  v_styles text[] := coalesce(p_style_slugs, '{}');
begin
  select status into v_status from public.profiles where id = v_uid;
  if v_uid is null or v_status is null then return public.rpc_error('NOT_FOUND'); end if;
  if v_status <> 'active' then return public.rpc_error('FORBIDDEN'); end if;
  if char_length(v_tagline) > 80 or (p_years_experience is not null and p_years_experience not between 0 and 60)
     or cardinality(v_styles) > 3
     or (select count(distinct s) from unnest(v_styles) s) <> cardinality(v_styles)
     or exists (select 1 from unnest(v_styles) s where not exists
                  (select 1 from public.style_tags t where t.slug = s and t.active)) then
    return public.rpc_error('VALIDATION');
  end if;
  if v_tagline is not null and public.internal_text_rejected(v_tagline) then
    return public.rpc_error_detail('VALIDATION', 'CONTENT_REJECTED');
  end if;
  update public.photographer_public
     set tagline = v_tagline, style_slugs = v_styles, years_experience = p_years_experience
   where owner_id = v_uid;
  return jsonb_build_object('ok', true, 'blockedReasons', to_jsonb(public.refresh_discovery_listing(v_uid)));
end $$;

create function public.owner_set_regions(p_region_ids smallint[], p_primary_id smallint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
begin
  select status into v_status from public.profiles where id = v_uid;
  if v_uid is null or v_status is null then return public.rpc_error('NOT_FOUND'); end if;
  if v_status <> 'active' then return public.rpc_error('FORBIDDEN'); end if;
  if p_region_ids is null or cardinality(p_region_ids) < 1 or p_primary_id is null then
    return public.rpc_error('VALIDATION');
  end if;
  if cardinality(p_region_ids) > 5 then return public.rpc_error('LIMIT_REACHED'); end if;
  if (select count(distinct x) from unnest(p_region_ids) x) <> cardinality(p_region_ids)
     or not (p_primary_id = any (p_region_ids)) then
    return public.rpc_error('VALIDATION');
  end if;
  -- khu vực đã ngừng (active = false): chỉ giữ được nếu thợ đã có từ trước, không chọn mới.
  if exists (select 1 from unnest(p_region_ids) x
              where not exists (select 1 from public.regions g where g.id = x and g.active)
                and not exists (select 1 from public.photographer_regions r where r.owner_id = v_uid and r.region_id = x)) then
    return public.rpc_error('VALIDATION');
  end if;
  delete from public.photographer_regions where owner_id = v_uid;
  insert into public.photographer_regions (owner_id, region_id, is_primary)
  select v_uid, x, x = p_primary_id from unnest(p_region_ids) x;
  perform public.refresh_discovery_listing(v_uid);
  return jsonb_build_object('ok', true);
end $$;

create function public.owner_set_categories(p_category_ids smallint[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
begin
  select status into v_status from public.profiles where id = v_uid;
  if v_uid is null or v_status is null then return public.rpc_error('NOT_FOUND'); end if;
  if v_status <> 'active' then return public.rpc_error('FORBIDDEN'); end if;
  if p_category_ids is null or cardinality(p_category_ids) < 1 then return public.rpc_error('VALIDATION'); end if;
  if cardinality(p_category_ids) > 4 then return public.rpc_error('LIMIT_REACHED'); end if;
  if (select count(distinct x) from unnest(p_category_ids) x) <> cardinality(p_category_ids)
     or exists (select 1 from unnest(p_category_ids) x
                 where not exists (select 1 from public.shoot_categories c where c.id = x and c.active)
                   and not exists (select 1 from public.photographer_categories r where r.owner_id = v_uid and r.category_id = x)) then
    return public.rpc_error('VALIDATION');
  end if;
  delete from public.photographer_categories where owner_id = v_uid;
  insert into public.photographer_categories (owner_id, category_id) select v_uid, x from unnest(p_category_ids) x;
  perform public.refresh_discovery_listing(v_uid);
  return jsonb_build_object('ok', true);
end $$;

-- Upload (docs/28 s3.3, s5.4). Order: auth, owner, flag PHOTO_UPLOAD_ENABLED, input, consent (BR-61), caps, rate limit, insert.
-- Constants match packages/shared/src/media.ts: 60 samples, 30 uploads/day, 10 MiB, long edge 1200..6000 px (avatar: min 480).
create function public.owner_create_media_upload(
  p_kind text, p_category_id smallint, p_mime text, p_bytes integer, p_width integer, p_height integer,
  p_sha256 text, p_has_people boolean default false, p_subjects_consent boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_terms text;
  v_id uuid := gen_random_uuid();
  v_ext text;
  v_long integer;
  v_min integer;
  v_path text;
begin
  select status, terms_version into v_status, v_terms from public.profiles where id = v_uid;
  if v_uid is null or v_status is null then return public.rpc_error('NOT_FOUND'); end if;
  if v_status <> 'active' then return public.rpc_error('FORBIDDEN'); end if;
  if not public.internal_feature_enabled('PHOTO_UPLOAD_ENABLED') then
    return public.rpc_error_detail('FORBIDDEN', 'FEATURE_DISABLED');
  end if;

  if p_kind is null or p_kind not in ('sample', 'avatar') or p_sha256 is null or lower(p_sha256) !~ '^[0-9a-f]{64}$'
     or p_bytes is null or p_width is null or p_height is null or p_width < 1 or p_height < 1
     or (p_kind = 'avatar' and p_category_id is not null) then
    return public.rpc_error('VALIDATION');
  end if;
  v_ext := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end;
  if v_ext is null then return public.rpc_error_detail('VALIDATION', 'FILE_TYPE'); end if;
  if p_bytes < 1 or p_bytes > 10485760 then return public.rpc_error_detail('VALIDATION', 'FILE_TOO_LARGE'); end if;
  v_long := greatest(p_width, p_height);
  if v_long > 6000 then return public.rpc_error_detail('VALIDATION', 'FILE_TOO_LARGE'); end if;
  v_min := 1200;
  if p_kind = 'avatar' then v_min := 480; end if;
  if v_long < v_min then
    return public.rpc_error_detail('VALIDATION', 'IMAGE_TOO_SMALL');
  end if;
  if p_category_id is not null and not exists (select 1 from public.shoot_categories c where c.id = p_category_id and c.active) then
    return public.rpc_error('VALIDATION');
  end if;
  -- BR-61: ảnh có người phải kèm cam kết đồng ý; thiếu → không tạo hàng
  if coalesce(p_has_people, false) and not coalesce(p_subjects_consent, false) then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['CONSENT_REQUIRED']);
  end if;

  -- D5: ≤ 60 ảnh mẫu còn sống (đang tải/xử lý/chờ duyệt/đã duyệt; không tính removed/rejected); avatar chờ ≤ 3
  if p_kind = 'sample' and (select count(*) from public.portfolio_media m
       where m.owner_id = v_uid and m.kind = 'sample' and m.status not in ('removed', 'rejected')) >= 60 then
    return public.rpc_error_detail('LIMIT_REACHED', 'MAX_SAMPLES');
  end if;
  if p_kind = 'avatar' and (select count(*) from public.portfolio_media m
       where m.owner_id = v_uid and m.kind = 'avatar' and m.status in ('uploading', 'processing', 'pending_review')) >= 3 then
    return public.rpc_error_detail('LIMIT_REACHED', 'MAX_PENDING_AVATARS');
  end if;
  if exists (select 1 from public.portfolio_media m
              where m.owner_id = v_uid and m.content_sha256 = lower(p_sha256) and m.status <> 'removed') then
    return public.rpc_error('ALREADY_EXISTS');
  end if;
  if not public.system_rate_limit('mup:' || v_uid::text, 30, 86400) then
    return public.rpc_error_detail('LIMIT_REACHED', 'DAILY_UPLOADS');
  end if;

  v_path := v_uid::text || '/' || v_id::text || '/original.' || v_ext;
  begin
    insert into public.portfolio_media (id, owner_id, kind, category_id, original_path, mime, bytes, width, height,
                                        content_sha256, has_people, subjects_consent, subjects_consent_at, subjects_consent_version,
                                        sort_order)
    values (v_id, v_uid, p_kind, p_category_id, v_path, p_mime, p_bytes, p_width, p_height, lower(p_sha256),
            coalesce(p_has_people, false), coalesce(p_has_people, false) and coalesce(p_subjects_consent, false),
            case when coalesce(p_has_people, false) then now() end,
            case when coalesce(p_has_people, false) then v_terms end,
            coalesce((select max(sort_order) + 1 from public.portfolio_media where owner_id = v_uid and status <> 'removed'), 0));
  exception when unique_violation then
    return public.rpc_error('ALREADY_EXISTS');
  end;
  return jsonb_build_object('ok', true, 'mediaId', v_id, 'path', v_path);
end $$;

create function public.owner_finalize_media_upload(p_media_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  m public.portfolio_media%rowtype;
begin
  select * into m from public.portfolio_media where id = p_media_id and owner_id = v_uid and status <> 'removed' for update;
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if m.status <> 'uploading' then return public.rpc_error('INVALID_TRANSITION'); end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'portfolio-incoming' and o.name = m.original_path) then
    return public.rpc_error_detail('NOT_FOUND', 'FILE_MISSING');
  end if;
  update public.portfolio_media set status = 'processing', process_attempts = 0, next_attempt_at = now() where id = m.id;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ quản lý ảnh
create function public.owner_update_media(p_media_id uuid, p_caption text, p_category_id smallint, p_alt_text text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  m public.portfolio_media%rowtype;
  v_caption text := nullif(btrim(p_caption), '');
  v_alt text := nullif(btrim(p_alt_text), '');
begin
  select * into m from public.portfolio_media where id = p_media_id and owner_id = v_uid and status <> 'removed';
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if char_length(v_caption) > 120 or char_length(v_alt) > 200 or (m.kind = 'avatar' and p_category_id is not null)
     or (p_category_id is not null and p_category_id is distinct from m.category_id
         and not exists (select 1 from public.shoot_categories c where c.id = p_category_id and c.active)) then
    return public.rpc_error('VALIDATION');
  end if;
  if public.internal_text_rejected(v_caption) or public.internal_text_rejected(v_alt) then
    return public.rpc_error_detail('VALIDATION', 'CONTENT_REJECTED');
  end if;
  update public.portfolio_media set caption = v_caption, alt_text = v_alt, category_id = p_category_id where id = m.id;
  return jsonb_build_object('ok', true);
end $$;

create function public.owner_reorder_media(p_ordered_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_ordered_ids is null or cardinality(p_ordered_ids) > 200
     or (select count(distinct x) from unnest(p_ordered_ids) x) <> cardinality(p_ordered_ids)
     or (select count(*) from public.portfolio_media m
          where m.owner_id = v_uid and m.status <> 'removed' and m.id = any (p_ordered_ids)) <> cardinality(p_ordered_ids) then
    return public.rpc_error('VALIDATION');
  end if;
  update public.portfolio_media m set sort_order = o.ord - 1
    from unnest(p_ordered_ids) with ordinality as o(id, ord)
   where m.id = o.id and m.owner_id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

create function public.owner_set_media_hidden(p_media_id uuid, p_hidden boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_hidden is null then return public.rpc_error('VALIDATION'); end if;
  update public.portfolio_media set hidden_by_owner = p_hidden
   where id = p_media_id and owner_id = v_uid and status = 'approved';
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'blockedReasons', to_jsonb(public.refresh_discovery_listing(v_uid)));
end $$;

create function public.owner_set_cover(p_media_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  m public.portfolio_media%rowtype;
begin
  select * into m from public.portfolio_media where id = p_media_id and owner_id = v_uid and status <> 'removed';
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if m.kind <> 'sample' or m.status <> 'approved' or m.hidden_by_owner or m.hidden_by_operator then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['MEDIA_NOT_APPROVED']);
  end if;
  update public.photographer_public set cover_media_id = m.id where owner_id = v_uid;
  return jsonb_build_object('ok', true, 'blockedReasons', to_jsonb(public.refresh_discovery_listing(v_uid)));
end $$;

-- avatar_url suy diễn: đường dẫn trong bucket công khai (hợp ràng buộc profiles_avatar_path_only).
create function public.owner_set_avatar(p_media_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  m public.portfolio_media%rowtype;
begin
  select * into m from public.portfolio_media where id = p_media_id and owner_id = v_uid and status <> 'removed';
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  if m.kind <> 'avatar' or m.status <> 'approved' or m.hidden_by_operator then
    return public.rpc_error_detail('NOT_ELIGIBLE', null, array['MEDIA_NOT_APPROVED']);
  end if;
  update public.photographer_public set avatar_media_id = m.id where owner_id = v_uid;
  update public.profiles set avatar_url = m.id::text || '/w480.webp' where id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

create function public.owner_delete_media(p_media_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  m public.portfolio_media%rowtype;
begin
  select * into m from public.portfolio_media where id = p_media_id and owner_id = v_uid and status <> 'removed' for update;
  if v_uid is null or not found then return public.rpc_error('NOT_FOUND'); end if;
  update public.portfolio_media set status = 'removed', removed_at = now() where id = m.id;
  update public.photographer_public
     set cover_media_id = case when cover_media_id = m.id then null else cover_media_id end,
         avatar_media_id = case when avatar_media_id = m.id then null else avatar_media_id end
   where owner_id = v_uid;
  if m.kind = 'avatar' then
    update public.profiles set avatar_url = null where id = v_uid and avatar_url like m.id::text || '/%';
  end if;
  update public.moderation_items set status = 'decided', decided_at = now()
   where subject_type = 'media' and subject_id = m.id and status <> 'decided';
  return jsonb_build_object('ok', true, 'blockedReasons', to_jsonb(public.refresh_discovery_listing(v_uid)));
end $$;

-- ============================================================ khiếu nại ảnh bị từ chối (BR-59)
create function public.owner_appeal_media(p_media_id uuid, p_body text, p_evidence_path text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  m public.portfolio_media%rowtype;
  v_body text := btrim(p_body);
  v_appeal bigint;
begin
  select * into m from public.portfolio_media where id = p_media_id and owner_id = v_uid and status = 'rejected';
  if v_uid is null or not found or m.reject_code !~ '^P0[1-9]$' then return public.rpc_error('NOT_FOUND'); end if;
  if v_body is null or char_length(v_body) not between 1 and 500 then return public.rpc_error('VALIDATION'); end if;
  if p_evidence_path is not null and (
       p_evidence_path !~ ('^' || v_uid::text || '/' || m.id::text || '/evidence\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'portfolio-incoming' and o.name = p_evidence_path)) then
    return public.rpc_error('VALIDATION');
  end if;
  if exists (select 1 from public.moderation_appeals a where a.media_id = m.id) then
    return public.rpc_error('ALREADY_EXISTS');
  end if;
  if m.reviewed_at is null or m.reviewed_at < now() - interval '14 days' then
    return public.rpc_error('WINDOW_CLOSED');
  end if;
  insert into public.moderation_appeals (subject_type, media_id, appellant_id, appellant_role, body, evidence_path)
  values ('media', m.id, v_uid, 'owner', v_body, p_evidence_path) returning id into v_appeal;
  insert into public.moderation_items (subject_type, subject_id, subject_num, owner_id, priority, flags)
  values ('appeal', m.id, v_appeal, v_uid, 1, '{}');
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'media_appealed', jsonb_build_object('mediaId', m.id, 'rejectCode', m.reject_code));
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ thông báo kiểm duyệt (X27): ảnh bị từ chối + bậc xử lý, 12 tháng
create function public.owner_list_moderation_notices(p_cursor timestamptz default null, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_items jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('NOT_FOUND');
  end if;
  with media_notices as (
    select 'media'::text as notice_type, m.id::text as subject_id, 'media_rejected'::text as kind, null::smallint as level,
           m.reject_code as reason_code, m.reviewed_at as created_at, null::timestamptz as expires_at, null::boolean as active,
           (a.id is null and m.reviewed_at > now() - interval '14 days') as appealable,
           case when a.id is null then m.reviewed_at + interval '14 days' end as appeal_deadline,
           case when a.id is not null then jsonb_build_object('status', a.status, 'decidedAt', a.decided_at,
                                                               'decisionReasonCode', a.decision_reason_code) end as appeal
      from public.portfolio_media m
      left join public.moderation_appeals a on a.media_id = m.id
     where m.owner_id = v_uid and m.status = 'rejected' and m.reject_code ~ '^P0[1-9]$'
       and m.reviewed_at > now() - interval '12 months'
       and (m.reviewed_at > now() - interval '14 days' or a.id is not null)
  ), action_notices as (
    select 'action'::text, x.id::text, x.kind, x.level, x.reason_code, x.created_at, x.expires_at, x.active,
           (a.id is null and x.level >= 1 and x.created_at > now() - interval '14 days'),
           case when a.id is null and x.level >= 1 then x.created_at + interval '14 days' end,
           case when a.id is not null then jsonb_build_object('status', a.status, 'decidedAt', a.decided_at,
                                                               'decisionReasonCode', a.decision_reason_code) end
      from public.moderation_actions x
      left join public.moderation_appeals a on a.action_id = x.id
     where x.owner_id = v_uid and x.level >= 1 and x.created_at > now() - interval '12 months'
  ), allr as (
    select * from media_notices union all select * from action_notices
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'noticeType', notice_type, 'subjectId', subject_id, 'kind', kind, 'level', level, 'reasonCode', reason_code,
           'createdAt', created_at, 'expiresAt', expires_at, 'active', active, 'appealable', appealable,
           'appealDeadline', appeal_deadline, 'appeal', appeal)) order by created_at desc), '[]'::jsonb)
    into v_items
    from (select * from allr where p_cursor is null or created_at < p_cursor order by created_at desc limit v_limit) t;
  return jsonb_build_object('ok', true, 'items', v_items);
end $$;

-- ============================================================ grants
revoke all on function
  public.owner_update_public_profile(text, text[], smallint), public.owner_set_regions(smallint[], smallint),
  public.owner_set_categories(smallint[]),
  public.owner_create_media_upload(text, smallint, text, integer, integer, integer, text, boolean, boolean),
  public.owner_finalize_media_upload(uuid), public.owner_update_media(uuid, text, smallint, text),
  public.owner_reorder_media(uuid[]), public.owner_set_media_hidden(uuid, boolean), public.owner_set_cover(uuid),
  public.owner_set_avatar(uuid), public.owner_delete_media(uuid), public.owner_appeal_media(uuid, text, text),
  public.owner_list_moderation_notices(timestamptz, integer)
from public, anon, authenticated;
grant execute on function
  public.owner_update_public_profile(text, text[], smallint), public.owner_set_regions(smallint[], smallint),
  public.owner_set_categories(smallint[]),
  public.owner_create_media_upload(text, smallint, text, integer, integer, integer, text, boolean, boolean),
  public.owner_finalize_media_upload(uuid), public.owner_update_media(uuid, text, smallint, text),
  public.owner_reorder_media(uuid[]), public.owner_set_media_hidden(uuid, boolean), public.owner_set_cover(uuid),
  public.owner_set_avatar(uuid), public.owner_delete_media(uuid), public.owner_appeal_media(uuid, text, text),
  public.owner_list_moderation_notices(timestamptz, integer)
to authenticated;
