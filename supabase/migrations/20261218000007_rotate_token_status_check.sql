-- Tồn sau 3A: owner_rotate_booking_token không kiểm trạng thái ở server (chỉ UI giới hạn).
-- Quy tắc (docs/13 §5, BR-14): link /b/<token> còn dùng sau cọc để khách xem trạng thái (tóm tắt đến
-- ends_at + 30 ngày) nên thu hồi link lộ vẫn hợp lệ ở awaiting_deposit, pending_confirmation, confirmed,
-- completed, no_show. Chỉ chặn trạng thái kết thúc không còn gì để bảo vệ: cancelled, expired
-- (không còn cọc/giờ chiếm; khách không còn việc cần làm với link) → INVALID_TRANSITION.
-- Thân hàm giữ như bản 20261210000003 + kiểm trạng thái + search_path = public, pg_temp (L2).
create or replace function public.owner_rotate_booking_token(p_booking_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
  v_token text;
begin
  select * into b from public.bookings
   where id = p_booking_id and owner_id = auth.uid() and deleted_at is null for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if b.status in ('cancelled', 'expired') then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  update public.bookings set public_token = public.gen_public_token()
   where id = b.id returning public_token into v_token;
  insert into public.booking_events (booking_id, owner_id, actor, event)
  values (b.id, b.owner_id, 'owner', 'token_rotated');
  return jsonb_build_object('ok', true, 'publicToken', v_token);
end $$;

revoke all on function public.owner_rotate_booking_token(uuid) from public;
