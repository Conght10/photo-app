-- Thợ chuyển trạng thái một booking công khai đã quá hạn giữ chỗ trong lúc pg_cron chưa chạy
-- (≤ 1 phút): trước đây vẫn xác nhận được dù trang của khách đã hiện "hết hạn" (BR-07).
-- Giữ nguyên chữ ký nên quyền execute (chỉ authenticated) không đổi.
create or replace function public.owner_set_booking_status(
  p_booking_id uuid, p_to text, p_amount_vnd bigint default null,
  p_refund_vnd bigint default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := auth.uid();
  b public.bookings%rowtype;
  v_from text;
  v_paid bigint;
begin
  select * into b from public.bookings
   where id = p_booking_id and owner_id = v_uid and deleted_at is null
   for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  v_from := b.status;

  -- BR-07: hold công khai đã quá hạn thì coi như hết hạn ngay (không chờ pg_cron), giống trang
  -- của khách đang thấy. Tiền đến muộn → thợ tạo lại booking thủ công (BF-03, BF-06).
  if v_from = 'awaiting_deposit' and b.source = 'public' and b.hold_expires_at <= now() then
    update public.bookings set status = 'expired' where id = b.id;
    insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status)
    values (b.id, b.owner_id, 'system', 'expired', 'awaiting_deposit', 'expired');
    return public.rpc_error('INVALID_TRANSITION');
  end if;

  if not (v_from, p_to) in (
      ('awaiting_deposit', 'confirmed'), ('awaiting_deposit', 'cancelled'),
      ('pending_confirmation', 'confirmed'), ('pending_confirmation', 'cancelled'),
      ('confirmed', 'completed'), ('confirmed', 'cancelled'), ('confirmed', 'no_show')) then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if p_to = 'no_show' and now() < b.starts_at then
    return public.rpc_error('INVALID_TRANSITION');
  end if;
  if (p_amount_vnd is not null and p_amount_vnd < 0) or (p_refund_vnd is not null and p_refund_vnd < 0)
     or char_length(p_note) > 300 then
    return public.rpc_error('VALIDATION');
  end if;

  select coalesce(sum(case when kind = 'refund' then -amount_vnd else amount_vnd end), 0)
    into v_paid from public.payments where booking_id = b.id;

  if v_from = 'awaiting_deposit' and p_to = 'confirmed' then
    -- BR-15: ghi số tiền thực nhận
    if coalesce(p_amount_vnd, b.deposit_vnd) <= 0 then
      return public.rpc_error('VALIDATION');
    end if;
    insert into public.payments (booking_id, owner_id, kind, amount_vnd, note)
    values (b.id, b.owner_id, 'deposit', coalesce(p_amount_vnd, b.deposit_vnd), p_note);
  elsif p_to = 'completed' and coalesce(p_amount_vnd, 0) > 0 then
    insert into public.payments (booking_id, owner_id, kind, amount_vnd, note)
    values (b.id, b.owner_id, 'balance', p_amount_vnd, p_note);
  elsif v_from = 'confirmed' and p_to = 'cancelled' then
    -- BF-08: đã có tiền thì phải nói rõ hoàn bao nhiêu (0 = không hoàn)
    if v_paid > 0 and p_refund_vnd is null then
      return public.rpc_error('VALIDATION');
    end if;
    if coalesce(p_refund_vnd, 0) > v_paid then
      return public.rpc_error('VALIDATION');
    end if;
    if coalesce(p_refund_vnd, 0) > 0 then
      insert into public.payments (booking_id, owner_id, kind, amount_vnd, note)
      values (b.id, b.owner_id, 'refund', p_refund_vnd, p_note);
    end if;
  end if;

  update public.bookings
     set status = p_to,
         hold_expires_at = case when p_to = 'awaiting_deposit' then hold_expires_at end,
         cancel_reason = case when p_to = 'cancelled' then p_note else cancel_reason end
   where id = b.id;

  insert into public.booking_events (booking_id, owner_id, actor, event, from_status, to_status, data)
  values (b.id, b.owner_id, 'owner', p_to, v_from, p_to,
          jsonb_strip_nulls(jsonb_build_object('amountVnd', p_amount_vnd, 'refundVnd', p_refund_vnd)));

  return jsonb_build_object('ok', true, 'status', p_to);
end $$;
