-- P5 leftover 5 (docs/28 §2.x, §5.7 `admin_upsert_reserved_slug`, X26, T24): reserved_slugs.kind/active/created_at + RPC vận hành.
-- Chỉ slug `active` mới bị chặn: owner_complete_onboarding / owner_change_slug / owner_check_slug được tạo lại (create or replace,
-- cùng chữ ký, grant giữ nguyên) với điều kiện `and active`; owner_check_slug đổi search_path sang `public, pg_temp`.
-- Thêm slug đang được một hồ sơ dùng KHÔNG đổi slug của hồ sơ đó (audit ghi inUse để vận hành xử lý qua báo cáo mạo danh).

alter table public.reserved_slugs
  add column kind text not null default 'system' check (kind in ('route', 'brand', 'person', 'bank', 'system')),
  add column active boolean not null default true,
  add column created_at timestamptz not null default now();

update public.reserved_slugs set kind = 'bank' where slug in
  ('vietcombank', 'vietinbank', 'bidv', 'agribank', 'techcombank', 'mbbank', 'acb', 'vpbank', 'tpbank', 'sacombank',
   'momo', 'zalopay', 'napas');
update public.reserved_slugs set kind = 'brand' where slug in ('shotbook', 'zalo');
update public.reserved_slugs set kind = 'route' where slug in
  ('admin', 'api', 'app', 'book', 'login', 'logout', 'ops', 'pay', 'dieu-khoan', 'chinh-sach-rieng-tu', 'xoa-tai-khoan', 'bao-cao',
   'kham-pha', 'tai-khoan', 'dang-nhap', 'dang-ky', 'tro-giup', 'static', 'assets', 'robots', 'sitemap', 'report', 'settings',
   'signup', 'privacy', 'terms', 'help', 'support', 'www');
-- Đoạn đường dẫn app/web nêu ở docs/28 §5.7 (bản chưa có trong seed trước).
insert into public.reserved_slugs (slug, kind) values
  ('p', 'route'), ('b', 'route'), ('legal', 'route'), ('discover', 'route'), ('search', 'route'), ('catalog', 'route'),
  ('_next', 'route'), ('r', 'route'), ('s', 'route')
on conflict (slug) do nothing;

-- ============================================================ readers chỉ tính slug đang active
create or replace function public.owner_complete_onboarding(p_slug text, p_display_name text, p_terms_version text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  if exists (select 1 from public.profiles where id = v_uid) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
     or exists (select 1 from public.reserved_slugs where slug = p_slug and active)
     or exists (select 1 from public.slug_history where old_slug = p_slug
                 and released_at > now() - interval '90 days') then
    return public.rpc_error('SLUG_UNAVAILABLE');
  end if;
  begin
    insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at)
    values (v_uid, p_slug, btrim(p_display_name), p_terms_version, now());
  exception
    when unique_violation then return public.rpc_error('SLUG_UNAVAILABLE');
    when check_violation or not_null_violation then return public.rpc_error('VALIDATION');
  end;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.owner_change_slug(p_slug text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = v_uid for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p.slug = p_slug then
    return jsonb_build_object('ok', true);
  end if;
  if p.slug_changed_at is not null and p.slug_changed_at > now() - interval '30 days' then
    return public.rpc_error('SLUG_COOLDOWN');
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
     or exists (select 1 from public.reserved_slugs where slug = p_slug and active)
     or exists (select 1 from public.slug_history where old_slug = p_slug and owner_id <> v_uid
                  and released_at > now() - interval '90 days') then
    return public.rpc_error('SLUG_UNAVAILABLE');
  end if;

  begin
    update public.profiles set slug = p_slug, slug_changed_at = now() where id = v_uid;
  exception when unique_violation then
    return public.rpc_error('SLUG_UNAVAILABLE');
  end;
  delete from public.slug_history where old_slug = p_slug;  -- lấy lại slug cũ của chính mình
  insert into public.slug_history (old_slug, owner_id) values (p.slug, v_uid)
  on conflict (old_slug) do update set owner_id = excluded.owner_id, released_at = now();
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'slug_changed', jsonb_build_object('from', p.slug, 'to', p_slug));
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.owner_check_slug(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' then
    return public.rpc_error('VALIDATION');
  end if;
  return jsonb_build_object('ok', true, 'available', not (
    exists (select 1 from public.reserved_slugs where slug = p_slug and active)
    or exists (select 1 from public.profiles where slug = p_slug and id <> v_uid)
    or exists (select 1 from public.slug_history where old_slug = p_slug and owner_id <> v_uid
                 and released_at > now() - interval '90 days')));
end $$;

-- ============================================================ admin_upsert_reserved_slug (service_role only)
create function public.admin_upsert_reserved_slug(p_slug text, p_kind text, p_active boolean, p_reason text, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_created boolean;
  v_in_use boolean;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  if p_slug is null or p_slug !~ '^[a-z0-9_][a-z0-9_-]{0,39}$' or p_active is null
     or p_kind is null or p_kind not in ('route', 'brand', 'person', 'bank', 'system') then
    return public.rpc_error('VALIDATION');
  end if;
  insert into public.reserved_slugs (slug, kind, active) values (p_slug, p_kind, p_active)
  on conflict (slug) do update set kind = excluded.kind, active = excluded.active
  returning (xmax = 0) into v_created;
  select exists (select 1 from public.profiles where slug = p_slug) into v_in_use;
  insert into public.audit_log (actor, actor_id, action, reason, data)
  values ('operator', p_actor, 'reserved_slug_upserted', p_reason,
          jsonb_build_object('slug', p_slug, 'kind', p_kind, 'active', p_active, 'created', v_created, 'inUse', v_in_use));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'created', v_created, 'inUse', v_in_use);
end $$;
revoke all on function public.admin_upsert_reserved_slug(text, text, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_upsert_reserved_slug(text, text, boolean, text, uuid) to service_role;
