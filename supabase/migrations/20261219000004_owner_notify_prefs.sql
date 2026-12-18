-- Bước D2 `owner_notify_prefs` (docs/28 §2.16, §7.2): thợ tắt được push "đánh giá mới" và "nhắc ngày mai".
-- Cột có default true; thêm vào grant update cùng cơ chế các cột hồ sơ khác (không RPC riêng).
alter table public.profiles
  add column notify_new_reviews boolean not null default true,
  add column notify_tomorrow boolean not null default true;

grant update (notify_new_reviews, notify_tomorrow) on public.profiles to authenticated;

-- Thay thân hàm của bước D: tin đã nằm trong outbox mà thợ tắt sau đó vẫn bị bỏ qua (OPTED_OUT).
create or replace function public.internal_notification_opted_out(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_kind
    when 'review_received' then exists (select 1 from public.profiles where id = p_user and not notify_new_reviews)
    when 'tomorrow_reminder' then exists (select 1 from public.profiles where id = p_user and not notify_tomorrow)
    else false
  end
$$;

-- Job nhắc ngày mai: không tạo tin cho thợ đã tắt (như bản cũ + điều kiện notify_tomorrow).
create or replace function public.system_enqueue_tomorrow_reminders() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  insert into public.notifications_outbox (user_id, kind, dedupe_key, payload)
  select p.id, 'tomorrow_reminder',
         'tomorrow_reminder:' || p.id || ':' || ((now() at time zone p.timezone)::date + 1),
         jsonb_build_object('count', count(*))
    from public.profiles p
    join public.bookings b on b.owner_id = p.id
   where p.status = 'active' and p.notify_tomorrow and b.deleted_at is null
     and b.status in ('confirmed', 'awaiting_deposit', 'pending_confirmation')
     and (b.starts_at at time zone p.timezone)::date = (now() at time zone p.timezone)::date + 1
   group by p.id, p.timezone
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
