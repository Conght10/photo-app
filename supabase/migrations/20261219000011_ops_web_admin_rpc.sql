-- P3 — web vận hành nội bộ (ADR-024): RPC cho O1/O4/O5 + quản lý operators. service_role only.
-- Quy ước như 20261219000009: p_actor ∈ operators còn hiệu lực (OPERATOR_REQUIRED, 42501), p_reason ≥ 5 ký tự (REASON_REQUIRED, 22023),
-- thay đổi ghi audit_log(actor='operator', actor_id=p_actor). Dữ liệu audit chỉ chứa id + mã, không SĐT/token/ảnh.

-- ============================================================ operators: vai trò hiện tại + bootstrap / thu hồi
-- Web gọi mỗi request sau khi kiểm phiên aal2. Trả null nếu không phải operator hoặc đã thu hồi.
create function public.admin_get_operator_role(p_user_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select o.role from public.operators o where o.user_id = p_user_id and o.revoked_at is null
$$;

-- Thêm / đổi vai trò / khôi phục operator. p_actor = null CHỈ được phép khi chưa có operator nào còn hiệu lực
-- (bootstrap người đầu tiên, bắt buộc role admin, audit actor='system'). Còn lại p_actor phải là admin còn hiệu lực.
create function public.admin_add_operator(p_user_id uuid, p_role text, p_actor uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.operators%rowtype;
  v_bootstrap boolean;
  v_action text;
begin
  perform public.admin_require_reason(p_reason);
  if p_user_id is null or p_role is null or p_role not in ('moderator', 'admin') then
    return public.rpc_error('VALIDATION');
  end if;
  -- khoá để hai bootstrap đồng thời không cùng thành công
  lock table public.operators in share row exclusive mode;
  v_bootstrap := p_actor is null;
  if v_bootstrap then
    if exists (select 1 from public.operators x where x.revoked_at is null) or p_role <> 'admin' then
      raise exception 'OPERATOR_REQUIRED' using errcode = '42501';
    end if;
  else
    perform public.internal_require_operator(p_actor);
    if (select x.role from public.operators x where x.user_id = p_actor) <> 'admin' then
      raise exception 'OPERATOR_REQUIRED' using errcode = '42501';
    end if;
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    return public.rpc_error('NOT_FOUND');
  end if;

  select * into o from public.operators where user_id = p_user_id for update;
  if not found then
    insert into public.operators (user_id, role) values (p_user_id, p_role);
    v_action := 'operator_added';
  elsif o.revoked_at is not null then
    update public.operators set role = p_role, revoked_at = null where user_id = p_user_id;
    v_action := 'operator_added';
  elsif o.role = p_role then
    return public.rpc_error('ALREADY_EXISTS');
  else
    update public.operators set role = p_role where user_id = p_user_id;
    v_action := 'operator_role_changed';
  end if;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values (case when v_bootstrap then 'system' else 'operator' end, p_actor, v_action, p_reason,
          jsonb_build_object('userId', p_user_id, 'role', p_role, 'bootstrap', v_bootstrap));
  return jsonb_build_object('ok', true, 'userId', p_user_id, 'role', p_role);
end $$;

-- Thu hồi operator (revoked_at). Chỉ admin; không thu hồi admin cuối cùng. Phiên Auth còn hạn không còn tác dụng vì web
-- kiểm operators ở mỗi request.
create function public.admin_revoke_operator(p_user_id uuid, p_actor uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.operators%rowtype;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if (select x.role from public.operators x where x.user_id = p_actor) <> 'admin' then
    raise exception 'OPERATOR_REQUIRED' using errcode = '42501';
  end if;
  if p_user_id is null then return public.rpc_error('VALIDATION'); end if;
  lock table public.operators in share row exclusive mode;
  select * into o from public.operators where user_id = p_user_id and revoked_at is null for update;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if o.role = 'admin'
     and (select count(*) from public.operators x where x.role = 'admin' and x.revoked_at is null) <= 1 then
    return public.rpc_error_detail('FORBIDDEN', 'LAST_ADMIN');
  end if;
  update public.operators set revoked_at = now() where user_id = p_user_id;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values ('operator', p_actor, 'operator_revoked', p_reason, jsonb_build_object('userId', p_user_id, 'role', o.role));
  return jsonb_build_object('ok', true, 'userId', p_user_id);
end $$;

-- ============================================================ O1: chi tiết ảnh chờ duyệt (không ghi log xem)
-- Không trả SĐT/tài khoản ngân hàng/đường dẫn tệp của thợ; chỉ tên hiển thị, slug, trạng thái hồ sơ.
create function public.admin_get_media_review(p_media_id uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  m public.portfolio_media%rowtype;
  p public.profiles%rowtype;
  pp public.photographer_public%rowtype;
  i public.moderation_items%rowtype;
begin
  perform public.internal_require_operator(p_actor);
  select * into m from public.portfolio_media where id = p_media_id;
  if not found or m.status = 'removed' then return public.rpc_error('NOT_FOUND'); end if;
  select * into p from public.profiles where id = m.owner_id;
  select * into pp from public.photographer_public where owner_id = m.owner_id;
  select * into i from public.moderation_items
   where subject_type = 'media' and subject_id = m.id and status <> 'decided' order by id desc limit 1;
  return jsonb_build_object(
    'ok', true,
    'media', jsonb_strip_nulls(jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'status', m.status, 'categoryId', m.category_id, 'caption', m.caption, 'altText', m.alt_text,
      'width', m.width, 'height', m.height, 'hasPeople', m.has_people, 'subjectsConsent', m.subjects_consent,
      'rejectCode', m.reject_code, 'hiddenByOperator', m.hidden_by_operator, 'createdAt', m.created_at,
      'reviewedAt', m.reviewed_at, 'filesPurged', m.files_purged_at is not null)),
    'owner', jsonb_strip_nulls(jsonb_build_object(
      'id', m.owner_id, 'displayName', p.display_name, 'slug', p.slug, 'status', p.status, 'plan', p.plan,
      'memberSince', p.created_at, 'verified', pp.verified_at is not null,
      'approvedSampleCount', pp.approved_sample_count,
      'rejectedCount', (select count(*) from public.portfolio_media r where r.owner_id = m.owner_id and r.status = 'rejected'
                          and r.reject_code ~ '^P0[1-9]$'))),
    'item', case when i.id is not null then jsonb_strip_nulls(jsonb_build_object(
      'itemId', i.id, 'flags', to_jsonb(i.flags), 'status', i.status, 'claimedBy', i.claimed_by, 'claimedAt', i.claimed_at,
      'priority', i.priority, 'createdAt', i.created_at)) end,
    'history', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                  'decision', d.decision, 'reasonCode', d.reason_code, 'note', d.note, 'decidedBy', d.decided_by,
                  'createdAt', d.created_at)) order by d.created_at desc, d.id desc), '[]'::jsonb)
                  from (select * from public.moderation_decisions
                         where subject_type = 'media' and subject_id = m.id order by created_at desc, id desc limit 20) d));
end $$;

-- Cấp đường dẫn bản xem (w1920 trong portfolio-incoming) cho route ký URL ≤ 5 phút; MỖI LẦN gọi ghi audit_log
-- `media_preview_viewed` (27 §3.3). Không ghi đường dẫn/URL vào log, chỉ id ảnh.
create function public.admin_issue_media_preview(p_media_id uuid, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.portfolio_media%rowtype;
begin
  perform public.internal_require_operator(p_actor);
  select * into m from public.portfolio_media where id = p_media_id;
  if not found or m.status in ('removed', 'uploading', 'processing') then return public.rpc_error('NOT_FOUND'); end if;
  if m.files_purged_at is not null then return public.rpc_error_detail('NOT_FOUND', 'FILES_PURGED'); end if;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('operator', p_actor, m.owner_id, 'media_preview_viewed', jsonb_build_object('mediaId', m.id));
  return jsonb_build_object('ok', true, 'ownerId', m.owner_id, 'bucket', 'portfolio-incoming',
                            'path', m.owner_id::text || '/' || m.id::text || '/derived/w1920.webp');
end $$;

-- ============================================================ khiếu nại: đối tượng của một khiếu nại
-- Route cần mediaId + ownerId do SERVER tra (không tin client) để sao chép bản `derived` sang bucket công khai trước
-- admin_decide_appeal(upheld) — cùng điều kiện admin_decide_media(approve). Không trả nội dung khiếu nại.
create function public.admin_get_appeal_subject(p_appeal_id bigint, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  a public.moderation_appeals%rowtype;
  v_owner uuid;
begin
  perform public.internal_require_operator(p_actor);
  select * into a from public.moderation_appeals where id = p_appeal_id;
  if not found then return public.rpc_error('NOT_FOUND'); end if;
  if a.subject_type = 'media' then
    select m.owner_id into v_owner from public.portfolio_media m where m.id = a.media_id;
  else
    select x.owner_id into v_owner from public.moderation_actions x where x.id = a.action_id;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'appealId', a.id, 'subjectType', a.subject_type,
    'status', a.status, 'mediaId', a.media_id, 'ownerId', v_owner));
end $$;

-- ============================================================ O4: danh mục
-- p_kind: 'regions' | 'categories' | 'styles'. usage = số thợ đang dùng (để xem trước khi tắt).
create function public.admin_list_catalog(p_kind text, p_include_inactive boolean default true, p_actor uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_items jsonb;
  v_all boolean := coalesce(p_include_inactive, true);
begin
  perform public.internal_require_operator(p_actor);
  if p_kind = 'regions' then
    select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name, 'sortOrder', r.sort_order,
             'active', r.active, 'code', r.code, 'adminUnitVersion', r.admin_unit_version,
             'usage', (select count(*) from public.photographer_regions pr where pr.region_id = r.id)) order by r.sort_order, r.id), '[]'::jsonb)
      into v_items from public.regions r where v_all or r.active;
  elsif p_kind = 'categories' then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name,
             'sortOrder', c.sort_order, 'active', c.active, 'iconKey', c.icon_key,
             'usage', (select count(*) from public.photographer_categories pc where pc.category_id = c.id))) order by c.sort_order, c.id), '[]'::jsonb)
      into v_items from public.shoot_categories c where v_all or c.active;
  elsif p_kind = 'styles' then
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'sortOrder', s.sort_order,
             'active', s.active,
             'usage', (select count(*) from public.photographer_public pp where s.slug = any (pp.style_slugs))) order by s.sort_order, s.id), '[]'::jsonb)
      into v_items from public.style_tags s where v_all or s.active;
  else
    return public.rpc_error('VALIDATION');
  end if;
  return jsonb_build_object('ok', true, 'items', v_items);
end $$;

-- Upsert theo id (null = thêm mới, id = max + 1). Không xoá cứng; tắt = active false, không bị chặn bởi thợ đang dùng.
create function public.admin_upsert_category(p_id smallint, p_slug text, p_name text, p_icon_key text, p_sort_order smallint,
                                             p_active boolean, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id smallint := p_id;
  v_created boolean := false;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or p_active is null or char_length(p_icon_key) > 40 then
    return public.rpc_error('VALIDATION');
  end if;
  lock table public.shoot_categories in share row exclusive mode;
  if v_id is null then
    select coalesce(max(id), 0) + 1 into v_id from public.shoot_categories;
    insert into public.shoot_categories (id, slug, name, icon_key, sort_order, active)
    values (v_id, p_slug, btrim(p_name), nullif(btrim(p_icon_key), ''), coalesce(p_sort_order, 0), p_active);
    v_created := true;
  else
    update public.shoot_categories set slug = p_slug, name = btrim(p_name), icon_key = nullif(btrim(p_icon_key), ''),
           sort_order = coalesce(p_sort_order, sort_order), active = p_active where id = v_id;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
  end if;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values ('operator', p_actor, 'catalog_upserted', p_reason,
          jsonb_build_object('kind', 'categories', 'id', v_id, 'slug', p_slug, 'active', p_active, 'created', v_created));
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return public.rpc_error('ALREADY_EXISTS');
end $$;

create function public.admin_upsert_style_tag(p_id smallint, p_slug text, p_name text, p_sort_order smallint,
                                              p_active boolean, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id smallint := p_id;
  v_created boolean := false;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or p_active is null then
    return public.rpc_error('VALIDATION');
  end if;
  lock table public.style_tags in share row exclusive mode;
  if v_id is null then
    select coalesce(max(id), 0) + 1 into v_id from public.style_tags;
    insert into public.style_tags (id, slug, name, sort_order, active)
    values (v_id, p_slug, btrim(p_name), coalesce(p_sort_order, 0), p_active);
    v_created := true;
  else
    update public.style_tags set slug = p_slug, name = btrim(p_name), sort_order = coalesce(p_sort_order, sort_order),
           active = p_active where id = v_id;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
  end if;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values ('operator', p_actor, 'catalog_upserted', p_reason,
          jsonb_build_object('kind', 'styles', 'id', v_id, 'slug', p_slug, 'active', p_active, 'created', v_created));
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return public.rpc_error('ALREADY_EXISTS');
end $$;

create function public.admin_upsert_region(p_id smallint, p_code text, p_slug text, p_name text, p_admin_unit_version text,
                                           p_sort_order smallint, p_active boolean, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id smallint := p_id;
  v_created boolean := false;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or p_code is null or char_length(btrim(p_code)) not between 1 and 30
     or p_admin_unit_version is null or char_length(btrim(p_admin_unit_version)) not between 1 and 20 or p_active is null then
    return public.rpc_error('VALIDATION');
  end if;
  lock table public.regions in share row exclusive mode;
  if v_id is null then
    select coalesce(max(id), 0) + 1 into v_id from public.regions;
    insert into public.regions (id, code, name, slug, admin_unit_version, sort_order, active)
    values (v_id, btrim(p_code), btrim(p_name), p_slug, btrim(p_admin_unit_version), coalesce(p_sort_order, 0), p_active);
    v_created := true;
  else
    update public.regions set code = btrim(p_code), name = btrim(p_name), slug = p_slug,
           admin_unit_version = btrim(p_admin_unit_version), sort_order = coalesce(p_sort_order, sort_order), active = p_active
     where id = v_id;
    if not found then return public.rpc_error('NOT_FOUND'); end if;
  end if;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values ('operator', p_actor, 'catalog_upserted', p_reason,
          jsonb_build_object('kind', 'regions', 'id', v_id, 'slug', p_slug, 'active', p_active, 'created', v_created));
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return public.rpc_error('ALREADY_EXISTS');
end $$;

-- ============================================================ O5: nhật ký vận hành (chỉ đọc)
-- p_filters: { action?, actorId?, from?, to? } (from/to là timestamptz ISO; to là cận trên loại trừ). p_cursor = id cuối của trang trước
-- (keyset, id giảm dần). Trả mới nhất trước. `data` đã bỏ các khoá có thể chứa PII; web lọc thêm lần nữa.
create function public.admin_list_audit(p_filters jsonb default '{}'::jsonb, p_cursor bigint default null, p_limit integer default 50,
                                        p_actor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_action text;
  v_actor_id uuid;
  v_from timestamptz;
  v_to timestamptz;
  v_items jsonb;
begin
  perform public.internal_require_operator(p_actor);
  if jsonb_typeof(v_f) <> 'object' then return public.rpc_error('VALIDATION'); end if;
  begin
    v_action := nullif(v_f ->> 'action', '');
    v_actor_id := nullif(v_f ->> 'actorId', '')::uuid;
    v_from := nullif(v_f ->> 'from', '')::timestamptz;
    v_to := nullif(v_f ->> 'to', '')::timestamptz;
  exception when others then
    return public.rpc_error('VALIDATION');
  end;
  if v_action is not null and v_action !~ '^[a-z0-9_]{1,60}$' then return public.rpc_error('VALIDATION'); end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', a.id, 'createdAt', a.created_at, 'actor', a.actor, 'actorId', a.actor_id, 'subjectOwnerId', a.subject_owner_id,
           'action', a.action, 'reason', a.reason,
           'data', a.data - 'phone' - 'token' - 'publicToken' - 'public_token' - 'bankAccountNo' - 'bank_account_no'
                          - 'email' - 'path' - 'url' - 'evidencePath')) order by a.id desc), '[]'::jsonb)
    into v_items
    from (select * from public.audit_log l
           where (v_action is null or l.action = v_action)
             and (v_actor_id is null or l.actor_id = v_actor_id)
             and (v_from is null or l.created_at >= v_from)
             and (v_to is null or l.created_at < v_to)
             and (p_cursor is null or l.id < p_cursor)
           order by l.id desc limit v_limit) a;
  return jsonb_build_object('ok', true, 'items', v_items,
    'nextCursor', case when jsonb_array_length(v_items) = v_limit then (v_items -> (v_limit - 1) ->> 'id')::bigint end);
end $$;

-- ============================================================ grants (service_role only)
revoke all on function
  public.admin_get_operator_role(uuid),
  public.admin_add_operator(uuid, text, uuid, text),
  public.admin_revoke_operator(uuid, uuid, text),
  public.admin_get_media_review(uuid, uuid),
  public.admin_issue_media_preview(uuid, uuid),
  public.admin_get_appeal_subject(bigint, uuid),
  public.admin_list_catalog(text, boolean, uuid),
  public.admin_upsert_category(smallint, text, text, text, smallint, boolean, text, uuid),
  public.admin_upsert_style_tag(smallint, text, text, smallint, boolean, text, uuid),
  public.admin_upsert_region(smallint, text, text, text, text, smallint, boolean, text, uuid),
  public.admin_list_audit(jsonb, bigint, integer, uuid)
from public, anon, authenticated;
grant execute on function
  public.admin_get_operator_role(uuid),
  public.admin_add_operator(uuid, text, uuid, text),
  public.admin_revoke_operator(uuid, uuid, text),
  public.admin_get_media_review(uuid, uuid),
  public.admin_issue_media_preview(uuid, uuid),
  public.admin_get_appeal_subject(bigint, uuid),
  public.admin_list_catalog(text, boolean, uuid),
  public.admin_upsert_category(smallint, text, text, text, smallint, boolean, text, uuid),
  public.admin_upsert_style_tag(smallint, text, text, smallint, boolean, text, uuid),
  public.admin_upsert_region(smallint, text, text, text, text, smallint, boolean, text, uuid),
  public.admin_list_audit(jsonb, bigint, integer, uuid)
to service_role;
