-- Bước H `discovery` — phần 2/4 (docs/28 §2.6.1, §5.4, §7.2, §4.4; P28-27, P28-28, P28-32, P28-56; BR-55, BR-56, X17).
-- Thay refresh_discovery_listing (cùng chữ ký, bước C 20261219000007) để phát discovery_paused/resumed và quản lý giờ trống;
-- thêm system_refresh_listings (cron 5 phút), owner_get_discovery_status, owner_set_discovery.

create or replace function public.refresh_discovery_listing(p_owner uuid) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v text[] := public.discovery_blockers(p_owner);
  pp public.photographer_public%rowtype;
  v_listed boolean;
  v_silent boolean := coalesce(current_setting('app.discovery_silent', true), '') = 'on';
begin
  select * into pp from public.photographer_public where owner_id = p_owner for update;
  if not found then
    return v;
  end if;
  v_listed := pp.discovery_enabled and cardinality(v) = 0;

  update public.photographer_public x
     set blocked_reasons = v,
         approved_sample_count = least(32767, (select count(*) from public.portfolio_media m
            where m.owner_id = p_owner and m.kind = 'sample' and m.status = 'approved'
              and not m.hidden_by_owner and not m.hidden_by_operator)),
         is_listed = v_listed,
         listed_at = case when v_listed then coalesce(x.listed_at, now()) else null end
   where x.owner_id = p_owner;

  if pp.is_listed and not v_listed then
    -- Gỡ: xoá giờ trống ngay (§4.4). Tin discovery_paused chỉ khi hệ thống tự gỡ (công tắc vẫn bật), ≤ 1 tin/24 giờ.
    delete from public.availability_days where owner_id = p_owner;
    delete from public.availability_dirty where owner_id = p_owner;
    update public.photographer_public set next_free_date = null, next_free_at = null where owner_id = p_owner;
    if pp.discovery_enabled and not v_silent
       and not exists (select 1 from public.notifications_outbox o
                        where o.user_id = p_owner and o.kind = 'discovery_paused' and o.created_at > now() - interval '24 hours') then
      insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
      values (p_owner, 'discovery_paused', 'discovery_paused:' || p_owner || ':' || extract(epoch from clock_timestamp())::bigint,
              jsonb_build_object('codes', to_jsonb(v)));
    end if;
  elsif not pp.is_listed and v_listed then
    -- Hiện: tính giờ trống lần đầu ngay. discovery_resumed chỉ khi trước đó đã có discovery_paused trong 30 ngày (§7.2).
    perform public.system_refresh_availability(p_owner);
    if not v_silent
       and exists (select 1 from public.notifications_outbox o
                    where o.user_id = p_owner and o.kind = 'discovery_paused' and o.created_at > now() - interval '30 days')
       and not exists (select 1 from public.notifications_outbox o
                        where o.user_id = p_owner and o.kind = 'discovery_resumed' and o.created_at > now() - interval '24 hours') then
      insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
      values (p_owner, 'discovery_resumed', 'discovery_resumed:' || p_owner || ':' || extract(epoch from clock_timestamp())::bigint, '{}'::jsonb);
    end if;
  end if;
  return v;
end $$;

-- Lưới an toàn BR-56 (≤ 5 phút): chỉ thợ đã bật hoặc đang hiện mới cần tính lại.
create function public.system_refresh_listings() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n integer := 0;
begin
  for r in select owner_id from public.photographer_public where discovery_enabled or is_listed loop
    perform public.refresh_discovery_listing(r.owner_id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.system_refresh_listings() from public, anon, authenticated;
grant execute on function public.system_refresh_listings() to service_role;

-- Hồ sơ ngừng hoạt động (suspended/deleted): gỡ khỏi Khám phá trong cùng transaction (BR-55); xoá tài khoản → tắt công tắc, không gửi tin.
create function public.profiles_status_discovery() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'deleted' then
    update public.photographer_public set discovery_enabled = false where owner_id = new.id;
  end if;
  perform public.refresh_discovery_listing(new.id);
  return null;
end $$;
revoke all on function public.profiles_status_discovery() from public, anon, authenticated, service_role;
create trigger profiles_status_discovery after update of status on public.profiles
  for each row when (old.status is distinct from new.status and new.status <> 'active')
  execute function public.profiles_status_discovery();

-- ============================================================ owner_get_discovery_status (§5.4)
create function public.owner_get_discovery_status() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles%rowtype;
  pp public.photographer_public%rowtype;
  v text[];
  v_codes text[] := array['PROFILE_ACTIVE', 'COVER_APPROVED', 'SAMPLES_MIN', 'PACKAGE_ACTIVE', 'REGION_SET',
                          'CATEGORY_SET', 'BANK_SET', 'VERIFIED', 'NOT_RESTRICTED', 'TERMS_ACCEPTED'];
  v_done integer;
begin
  select * into p from public.profiles where id = v_uid and status <> 'deleted';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v := public.refresh_discovery_listing(v_uid);       -- trạng thái tính lại, không dựa vào dữ liệu có thể lệch
  select * into pp from public.photographer_public where owner_id = v_uid;

  -- Độ đầy đủ hồ sơ (24 BR-41): avatar, bìa, giới thiệu, thể loại, khu vực, ≥ 6 ảnh mẫu, gói đủ "gồm gì", tài khoản nhận cọc
  v_done := (case when exists (select 1 from public.portfolio_media m where m.id = pp.avatar_media_id and m.owner_id = v_uid
                                and m.kind = 'avatar' and m.status = 'approved' and not m.hidden_by_owner and not m.hidden_by_operator)
                  then 1 else 0 end)
          + (case when 'COVER_APPROVED' <> all (v) then 1 else 0 end)
          + (case when nullif(btrim(coalesce(p.bio, '')), '') is not null then 1 else 0 end)
          + (case when 'CATEGORY_SET' <> all (v) then 1 else 0 end)
          + (case when 'REGION_SET' <> all (v) then 1 else 0 end)
          + (case when 'SAMPLES_MIN' <> all (v) then 1 else 0 end)
          + (case when 'PACKAGE_ACTIVE' <> all (v) then 1 else 0 end)
          + (case when 'BANK_SET' <> all (v) then 1 else 0 end);

  return jsonb_build_object(
    'ok', true,
    'enabled', pp.discovery_enabled,
    'isListed', pp.is_listed,
    'state', case when p.status = 'suspended' then 'suspended'
                  when pp.is_listed then 'live'
                  when pp.discovery_enabled then 'paused'
                  else 'off' end,
    'blockedReasons', to_jsonb(v),
    'checklist', (select jsonb_agg(jsonb_build_object('code', c, 'ok', c <> all (v)) order by o) from unnest(v_codes) with ordinality t(c, o)),
    'completeness', jsonb_build_object('done', v_done, 'total', 8),
    'approvedSamples', pp.approved_sample_count,
    'needed', jsonb_build_object('samples', 6));
end $$;

-- ============================================================ owner_set_discovery (§5.4, X17)
create function public.owner_set_discovery(p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles%rowtype;
  v text[];
  pp public.photographer_public%rowtype;
begin
  if p_enabled is null then
    return public.rpc_error('VALIDATION');
  end if;
  select * into p from public.profiles where id = v_uid and status <> 'deleted';
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  -- X17: thợ bị khoá không bật được (tắt luôn được)
  if p_enabled and p.status = 'suspended' then
    return public.rpc_error('FORBIDDEN');
  end if;
  update public.photographer_public set discovery_enabled = p_enabled where owner_id = v_uid;
  -- Thợ tự bật/tắt: không phát discovery_paused/resumed (tin chỉ cho thay đổi do hệ thống)
  perform set_config('app.discovery_silent', 'on', true);
  v := public.refresh_discovery_listing(v_uid);
  perform set_config('app.discovery_silent', 'off', true);
  select * into pp from public.photographer_public where owner_id = v_uid;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action, data)
  values ('owner', v_uid, v_uid, 'discovery_toggled', jsonb_build_object('enabled', p_enabled));
  return jsonb_build_object('ok', true, 'isListed', pp.is_listed,
    'state', case when pp.is_listed then 'live' when pp.discovery_enabled then 'paused' else 'off' end,
    'blockedReasons', to_jsonb(v));
end $$;

revoke all on function public.owner_get_discovery_status(), public.owner_set_discovery(boolean) from public, anon, service_role;
grant execute on function public.owner_get_discovery_status(), public.owner_set_discovery(boolean) to authenticated;

select cron.schedule('shotbook-listings', '*/5 * * * *', $$select public.system_refresh_listings()$$);
