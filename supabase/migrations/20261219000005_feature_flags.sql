-- `feature_flags` (docs/28 §2.18, X22): cờ tắt khẩn cấp phía DB cho RPC mà app gọi thẳng Supabase.
-- RLS bật, KHÔNG grant cho client; đọc qua internal_feature_enabled (RPC khác gọi), ghi qua admin_set_feature_flag.
-- Theo ADR-025 (tính năng phía khách phát hành sau cờ), cờ MẶC ĐỊNH TẮT: bật khi đủ điều kiện ADR-021.
-- (docs/28 §2.18 phác `default true`; ở đây chọn false cho an toàn — xem báo cáo.)
create table public.feature_flags (
  key text primary key check (key in ('PHOTO_UPLOAD_ENABLED')),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.feature_flags enable row level security;

insert into public.feature_flags (key, enabled) values ('PHOTO_UPLOAD_ENABLED', false);

-- Khoá không tồn tại → false (coi như tắt).
create function public.internal_feature_enabled(p_key text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select f.enabled from public.feature_flags f where f.key = p_key), false)
$$;
revoke all on function public.internal_feature_enabled(text) from public, anon, authenticated, service_role;

-- Vận hành bật/tắt cờ (service_role, bắt buộc lý do; p_actor ghi vào audit_log.actor_id — bảng `operators` làm ở bước C/I
-- nên chưa kiểm p_actor thuộc operators).
create function public.admin_set_feature_flag(p_key text, p_enabled boolean, p_reason text, p_actor uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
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
revoke all on function public.admin_set_feature_flag(text, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_set_feature_flag(text, boolean, text, uuid) to service_role;
