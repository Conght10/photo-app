-- BF-01 bước 1/3, BF-12: kiểm tra slug còn trống "trực tiếp" khi thợ gõ.
-- Thợ không đọc được hồ sơ người khác (RLS) và reserved_slugs không cấp cho client → cần RPC.
-- Chỉ trả có/không: slug của hồ sơ đang hoạt động vốn đã công khai qua trang /<slug>.
create function public.owner_check_slug(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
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
    exists (select 1 from public.reserved_slugs where slug = p_slug)
    or exists (select 1 from public.profiles where slug = p_slug and id <> v_uid)
    or exists (select 1 from public.slug_history where old_slug = p_slug and owner_id <> v_uid
                 and released_at > now() - interval '90 days')));
end $$;

revoke all on function public.owner_check_slug(text) from public, anon, authenticated;
grant execute on function public.owner_check_slug(text) to authenticated;
