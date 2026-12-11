-- Gửi push từ notifications_outbox (docs/04 §5): Edge Function `notify` lấy lô, gửi Expo Push, ghi kết quả.
-- Kích hoạt: trigger sau khi chèn outbox (gần như tức thì) + pg_cron mỗi phút (thử lại, bù khi lỡ).
-- URL và khoá gọi `notify` nằm trong Supabase Vault (`notify_url`, `notify_secret`) — thiếu thì không làm gì.
create extension if not exists pg_net;

alter table public.notifications_outbox
  add column next_attempt_at timestamptz not null default now();

drop index if exists public.outbox_pending;
create index outbox_due on public.notifications_outbox (next_attempt_at) where status = 'pending';

-- Lấy tối đa p_limit tin đến hạn kèm token thiết bị + timezone của thợ. Mỗi tin được "thuê" 2 phút
-- (next_attempt_at) và tăng attempts, nên hai worker chạy song song không gửi trùng.
create function public.system_claim_notifications(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_rows jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'invalid limit';
  end if;
  with due as (
    select o.id
      from public.notifications_outbox o
     where o.status = 'pending' and o.next_attempt_at <= now()
     order by o.next_attempt_at, o.id
     limit p_limit
     for update skip locked
  ), leased as (
    update public.notifications_outbox o
       set attempts = o.attempts + 1,
           next_attempt_at = now() + interval '2 minutes'
      from due
     where o.id = due.id
    returning o.id, o.user_id, o.kind, o.payload, o.attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id,
           'kind', l.kind,
           'payload', l.payload,
           'attempts', l.attempts,
           'timeZone', p.timezone,
           'tokens', coalesce((select jsonb_agg(d.expo_token order by d.last_seen_at desc)
                                 from public.device_tokens d where d.user_id = l.user_id), '[]'::jsonb)
         ) order by l.id), '[]'::jsonb)
    into v_rows
    from leased l
    join public.profiles p on p.id = l.user_id;
  return v_rows;
end $$;

-- Ghi kết quả: [{ "id": 1, "ok": true } | { "id": 2, "ok": false, "error": "CODE" }] và token chết.
-- Thất bại → thử lại sau attempts² phút, tối đa 3 lần. Không có thiết bị / nội dung sai → dừng luôn.
create function public.system_complete_notifications(p_results jsonb, p_invalid_tokens jsonb default '[]')
returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  r jsonb;
  n integer := 0;
  v_error text;
begin
  if jsonb_typeof(p_results) <> 'array' or jsonb_typeof(p_invalid_tokens) <> 'array' then
    raise exception 'invalid input';
  end if;

  for r in select * from jsonb_array_elements(p_results) loop
    -- Chỉ nhận mã lỗi ngắn (không PII), vd. NO_DEVICE, BAD_PAYLOAD, HTTP_503, DeviceNotRegistered.
    v_error := left(regexp_replace(coalesce(r ->> 'error', 'UNKNOWN'), '[^A-Za-z0-9_]', '', 'g'), 60);
    if (r ->> 'ok')::boolean then
      update public.notifications_outbox
         set status = 'sent', sent_at = now(), last_error = null
       where id = (r ->> 'id')::bigint and status = 'pending';
    elsif v_error in ('NO_DEVICE', 'BAD_PAYLOAD') then
      update public.notifications_outbox
         set status = 'failed', last_error = v_error
       where id = (r ->> 'id')::bigint and status = 'pending';
    else
      update public.notifications_outbox
         set status = case when attempts >= 3 then 'failed' else 'pending' end,
             last_error = v_error,
             next_attempt_at = now() + make_interval(mins => attempts * attempts)
       where id = (r ->> 'id')::bigint and status = 'pending';
    end if;
    n := n + 1;
  end loop;

  delete from public.device_tokens
   where expo_token in (select jsonb_array_elements_text(p_invalid_tokens));
  return n;
end $$;

-- Gọi Edge Function `notify` (bất đồng bộ qua pg_net — request chỉ đi sau khi transaction commit).
create function public.system_dispatch_notifications() returns boolean
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notify_secret';
  if v_url is null or v_secret is null then
    return false;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret),
    timeout_milliseconds := 10000
  );
  return true;
end $$;

create function public.outbox_after_insert() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  -- Không bao giờ làm hỏng việc ghi nghiệp vụ (đặt lịch, báo đã chuyển) vì lỗi gửi push: cron sẽ quét lại.
  begin
    perform public.system_dispatch_notifications();
  exception when others then
    null;
  end;
  return null;
end $$;

create trigger outbox_dispatch after insert on public.notifications_outbox
  for each statement execute function public.outbox_after_insert();

revoke all on function public.system_claim_notifications(integer) from public, anon, authenticated;
revoke all on function public.system_complete_notifications(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.system_dispatch_notifications() from public, anon, authenticated;
revoke all on function public.outbox_after_insert() from public, anon, authenticated;
grant execute on function public.system_claim_notifications(integer) to service_role;
grant execute on function public.system_complete_notifications(jsonb, jsonb) to service_role;

select cron.schedule('shotbook-notify', '* * * * *', $$select public.system_dispatch_notifications()$$);
