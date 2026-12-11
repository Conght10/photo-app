-- docs/04 §1, docs/14 T1/T8/T10: giới hạn tần suất cho route công khai (Next.js server, service role).
-- Cửa sổ cố định; khoá là HMAC của IP/SĐT/token do server tính (docs/15 §2) — bảng không chứa PII thô.
-- Một câu insert ... on conflict nên nguyên tử khi nhiều request song song cùng khoá.
create function public.system_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_count integer;
begin
  if p_key is null or char_length(p_key) > 200 or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit arguments';
  end if;
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update
    set window_start = case when r.window_start <= now() - make_interval(secs => p_window_seconds)
                            then now() else r.window_start end,
        count = case when r.window_start <= now() - make_interval(secs => p_window_seconds)
                     then 1 else r.count + 1 end
  returning count into v_count;
  return v_count <= p_limit;
end $$;

revoke all on function public.system_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.system_rate_limit(text, integer, integer) to service_role;
