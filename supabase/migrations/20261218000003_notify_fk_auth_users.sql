-- L3 (docs/28 §2.15, migration D): device_tokens/notifications_outbox trỏ profiles (chỉ thợ) nên người dùng
-- không phải thợ (khách có tài khoản sau này) không đăng ký được thiết bị và tin của họ bị bỏ rơi im lặng.
-- Đổi FK sang auth.users(id) (on delete cascade); dữ liệu cũ nguyên vẹn vì profiles.id = auth.users.id.
-- Không tạo bảng phía khách. owner_register_device vẫn yêu cầu hồ sơ thợ (là RPC của thợ); RPC cho khách
-- sẽ thêm ở GĐ 6. Thêm `audience` ('owner' mặc định) để shared/push.ts sau này chọn bộ mẫu.
alter table public.device_tokens drop constraint device_tokens_user_id_fkey;
alter table public.device_tokens add constraint device_tokens_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.notifications_outbox drop constraint notifications_outbox_user_id_fkey;
alter table public.notifications_outbox add constraint notifications_outbox_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.notifications_outbox
  add column audience text not null default 'owner' check (audience in ('owner', 'customer'));

create index if not exists device_tokens_user on public.device_tokens (user_id);

-- Như bản cũ, nhưng left join profiles (tin của người không phải thợ vẫn được lấy; timezone mặc định
-- Asia/Ho_Chi_Minh) và trả thêm 'audience'.
create or replace function public.system_claim_notifications(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
    returning o.id, o.user_id, o.kind, o.payload, o.attempts, o.audience
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id,
           'kind', l.kind,
           'audience', l.audience,
           'payload', l.payload,
           'attempts', l.attempts,
           'timeZone', coalesce(p.timezone, 'Asia/Ho_Chi_Minh'),
           'tokens', coalesce((select jsonb_agg(d.expo_token order by d.last_seen_at desc)
                                 from public.device_tokens d where d.user_id = l.user_id), '[]'::jsonb)
         ) order by l.id), '[]'::jsonb)
    into v_rows
    from leased l
    left join public.profiles p on p.id = l.user_id;
  return v_rows;
end $$;

revoke all on function public.system_claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.system_claim_notifications(integer) to service_role;
