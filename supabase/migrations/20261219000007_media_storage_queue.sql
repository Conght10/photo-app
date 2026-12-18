-- Bước C — phần 2/5: bucket + Storage RLS (docs/28 §3.1, §3.5), điều kiện hiện Khám phá (§2.6.1), hàng đợi xử lý ảnh + cron.

-- ============================================================ buckets (tạo bằng migration, không tạo tay)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('portfolio-incoming', 'portfolio-incoming', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('portfolio-public', 'portfolio-public', true, 2097152, array['image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ============================================================ storage.objects policies
-- portfolio-incoming: chủ chỉ insert vào thư mục của mình VÀ đúng đường dẫn gốc của hàng đang `uploading`
-- (name = original_path), hoặc tệp bằng chứng khiếu nại `evidence.{ext}` của ảnh `rejected` chưa khiếu nại.
-- Hàm DEFINER vì policy chạy bằng quyền của người gọi mà authenticated không có quyền đọc moderation_appeals; chỉ nhìn
-- auth.uid() của chính người gọi nên không dò được hàng của người khác.
create function public.storage_can_upload_incoming(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select (storage.foldername(p_name))[1] = (select auth.uid())::text
     and exists (
       select 1 from public.portfolio_media m
        where m.id::text = (storage.foldername(p_name))[2]
          and m.owner_id = (select auth.uid())
          and ((m.status = 'uploading' and p_name = m.original_path)
            or (m.status = 'rejected' and p_name ~ '/evidence\.(jpg|png|webp)$'
                and not exists (select 1 from public.moderation_appeals a where a.media_id = m.id))))
$$;
revoke all on function public.storage_can_upload_incoming(text) from public, anon, authenticated;
grant execute on function public.storage_can_upload_incoming(text) to authenticated;
create policy pi_owner_insert on storage.objects for insert to authenticated
with check (bucket_id = 'portfolio-incoming' and public.storage_can_upload_incoming(name));
create policy pi_owner_select on storage.objects for select to authenticated
using (bucket_id = 'portfolio-incoming' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- KHÔNG policy update/delete cho authenticated; portfolio-public: không policy ghi cho bất kỳ role client nào
-- (bucket public → đọc không cần policy; không có quyền liệt kê vì không có policy select).

-- ============================================================ vận hành
create function public.internal_require_operator(p_actor uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_actor is null or not exists (select 1 from public.operators o where o.user_id = p_actor and o.revoked_at is null) then
    raise exception 'OPERATOR_REQUIRED' using errcode = '42501';
  end if;
end $$;
revoke all on function public.internal_require_operator(uuid) from public, anon, authenticated, service_role;

-- ============================================================ điều kiện hiện Khám phá (docs/28 §2.6.1)
-- Trả mã còn thiếu theo thứ tự cố định. TERMS_ACCEPTED so với phiên bản điều khoản hiện hành '2026-12'
-- (chưa có hằng TERMS_TWO_SIDED_VERSION; thay hằng này khi có điều khoản hai phía).
create function public.discovery_blockers(p_owner uuid) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  pp public.photographer_public%rowtype;
  v text[] := '{}';
begin
  select * into p from public.profiles where id = p_owner;
  select * into pp from public.photographer_public where owner_id = p_owner;
  if not found or p.id is null then
    return array['PROFILE_ACTIVE'];
  end if;
  if p.status <> 'active' then v := array_append(v, 'PROFILE_ACTIVE'); end if;
  if not exists (select 1 from public.portfolio_media m
                  where m.id = pp.cover_media_id and m.owner_id = p_owner and m.kind = 'sample' and m.status = 'approved'
                    and not m.hidden_by_owner and not m.hidden_by_operator) then
    v := array_append(v, 'COVER_APPROVED');
  end if;
  if (select count(*) from public.portfolio_media m
       where m.owner_id = p_owner and m.kind = 'sample' and m.status = 'approved'
         and not m.hidden_by_owner and not m.hidden_by_operator
         and m.id is distinct from pp.cover_media_id) < 6 then
    v := array_append(v, 'SAMPLES_MIN');
  end if;
  if not exists (select 1 from public.packages k where k.owner_id = p_owner and k.active
                  and k.price_vnd > 0 and k.inclusions_complete) then
    v := array_append(v, 'PACKAGE_ACTIVE');
  end if;
  if not exists (select 1 from public.photographer_regions r join public.regions g on g.id = r.region_id
                  where r.owner_id = p_owner and g.active) then
    v := array_append(v, 'REGION_SET');
  end if;
  if not exists (select 1 from public.photographer_categories where owner_id = p_owner) then
    v := array_append(v, 'CATEGORY_SET');
  end if;
  if p.bank_account_no is null then v := array_append(v, 'BANK_SET'); end if;
  if pp.verified_at is null then v := array_append(v, 'VERIFIED'); end if;
  if exists (select 1 from public.moderation_actions a
              where a.owner_id = p_owner and a.kind = 'discovery_hidden' and a.active
                and (a.expires_at is null or a.expires_at > now())) then
    v := array_append(v, 'NOT_RESTRICTED');
  end if;
  if p.terms_version < '2026-12' then v := array_append(v, 'TERMS_ACCEPTED'); end if;
  return v;
end $$;
revoke all on function public.discovery_blockers(uuid) from public, anon, authenticated, service_role;

-- Tính lại blocked_reasons / approved_sample_count / is_listed (= discovery_enabled và không còn mã thiếu).
-- Bước H bổ sung: outbox discovery_paused/resumed, job system_refresh_listings, owner_set_discovery.
create function public.refresh_discovery_listing(p_owner uuid) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v text[] := public.discovery_blockers(p_owner);
begin
  update public.photographer_public pp
     set blocked_reasons = v,
         approved_sample_count = least(32767, (select count(*) from public.portfolio_media m
            where m.owner_id = p_owner and m.kind = 'sample' and m.status = 'approved'
              and not m.hidden_by_owner and not m.hidden_by_operator)),
         is_listed = pp.discovery_enabled and cardinality(v) = 0,
         listed_at = case when pp.discovery_enabled and cardinality(v) = 0 then coalesce(pp.listed_at, now()) else null end
   where pp.owner_id = p_owner;
  return v;
end $$;
revoke all on function public.refresh_discovery_listing(uuid) from public, anon, authenticated, service_role;

-- ============================================================ hàng đợi xử lý ảnh (đi qua portfolio_media: processing + next_attempt_at)
-- Gọi Edge Function qua pg_net, như notify. Vault: media_process_url, media_gc_url, media_secret (thiếu → không làm gì).
create function public.internal_edge_post(p_url_name text, p_secret_name text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = p_url_name;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = p_secret_name;
  if v_url is null or v_secret is null then
    return false;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-media-secret', v_secret),
    timeout_milliseconds := 10000);
  return true;
end $$;
revoke all on function public.internal_edge_post(text, text) from public, anon, authenticated, service_role;

create function public.system_dispatch_media_jobs() returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.portfolio_media where status = 'processing' and next_attempt_at <= now()) then
    return false;
  end if;
  return public.internal_edge_post('media_process_url', 'media_secret');
end $$;
revoke all on function public.system_dispatch_media_jobs() from public, anon, authenticated;
grant execute on function public.system_dispatch_media_jobs() to service_role;

create function public.system_dispatch_media_gc() returns boolean
language sql security definer set search_path = public, pg_temp as $$
  select public.internal_edge_post('media_gc_url', 'media_secret')
$$;
revoke all on function public.system_dispatch_media_gc() from public, anon, authenticated;
grant execute on function public.system_dispatch_media_gc() to service_role;

-- Sau khi finalize (processing) → đẩy Edge ngay; lỗi gửi không bao giờ làm hỏng việc ghi (cron quét lại mỗi phút).
create function public.portfolio_media_after_processing() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    perform public.internal_edge_post('media_process_url', 'media_secret');
  exception when others then
    null;
  end;
  return null;
end $$;
revoke all on function public.portfolio_media_after_processing() from public, anon, authenticated, service_role;
create trigger portfolio_media_dispatch after update of status on public.portfolio_media
  for each row when (new.status = 'processing' and old.status is distinct from 'processing')
  execute function public.portfolio_media_after_processing();

select cron.schedule('shotbook-media', '* * * * *', $$select public.system_dispatch_media_jobs()$$);
select cron.schedule('shotbook-media-gc', '0 20 * * *', $$select public.system_dispatch_media_gc()$$);

-- ============================================================ ảnh pending_review → hàng chờ kiểm duyệt (+ cờ HAS_PEOPLE / DUP_OTHER_OWNER, BR-61/62)
-- Ngưỡng Hamming mặc định 6 (docs/28 §2.8; chỉnh theo dữ liệu thật ở `27` §4.4).
create function public.portfolio_media_enqueue_review() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_flags text[] := '{}';
begin
  if new.has_people then v_flags := array_append(v_flags, 'HAS_PEOPLE'); end if;
  if new.phash is not null and exists (
       select 1 from public.portfolio_media o
        where o.owner_id <> new.owner_id and o.phash is not null and o.status in ('pending_review', 'approved')
          and bit_count((o.phash # new.phash)::bit(64)) <= 6) then
    v_flags := array_append(v_flags, 'DUP_OTHER_OWNER');
  end if;
  insert into public.moderation_items (subject_type, subject_id, owner_id, priority, flags)
  values ('media', new.id, new.owner_id, case when 'DUP_OTHER_OWNER' = any (v_flags) then 1 else 0 end, v_flags)
  on conflict (subject_type, (coalesce(subject_id::text, '')), (coalesce(subject_num, 0))) where status <> 'decided'
  do nothing;
  return null;
end $$;
revoke all on function public.portfolio_media_enqueue_review() from public, anon, authenticated, service_role;
create trigger portfolio_media_enqueue_review after update of status on public.portfolio_media
  for each row when (new.status = 'pending_review' and old.status is distinct from 'pending_review')
  execute function public.portfolio_media_enqueue_review();
