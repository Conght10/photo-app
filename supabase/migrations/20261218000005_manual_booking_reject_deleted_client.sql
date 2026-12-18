-- Tồn sau 3A: owner_create_manual_booking nhận p_client_id của khách đã xoá mềm (docs/15, CLAUDE.md §3).
-- Sửa: chọn theo id phải lọc `deleted_at is null`; khách đã xoá → NOT_FOUND (cùng mã với id lạ/của thợ khác,
-- không lộ việc id tồn tại). Thân hàm giữ nguyên bản 20261210000003, chỉ thêm điều kiện đó và đặt
-- search_path = public, pg_temp (L2). create or replace giữ nguyên quyền execute đã grant.
create or replace function public.owner_create_manual_booking(
  p_client_id uuid, p_client jsonb, p_package_id uuid, p_custom jsonb,
  p_starts_at timestamptz, p_paid_deposit_vnd bigint default 0,
  p_location text default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_client public.clients%rowtype;
  v_pkg public.packages%rowtype;
  v_name text;
  v_total bigint;
  v_deposit bigint;
  v_duration integer;
  v_status text;
  b public.bookings%rowtype;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_starts_at is null or coalesce(p_paid_deposit_vnd, 0) < 0 then
    return public.rpc_error('VALIDATION');
  end if;

  if p_package_id is not null then
    select * into v_pkg from public.packages where id = p_package_id and owner_id = v_uid;
    if not found then
      return public.rpc_error('NOT_FOUND');
    end if;
    v_name := v_pkg.name;
    v_total := v_pkg.price_vnd;
    v_duration := v_pkg.duration_min;
    v_deposit := public.compute_deposit_vnd(v_total, v_pkg.deposit_percent);
  else
    v_name := btrim(p_custom ->> 'name');
    v_total := (p_custom ->> 'priceVnd')::bigint;
    v_duration := (p_custom ->> 'durationMin')::integer;
    v_deposit := coalesce((p_custom ->> 'depositVnd')::bigint, 0);
    if v_name is null or v_name = '' or v_total is null or v_total < 0
       or v_duration is null or v_duration not between 15 and 960 or v_deposit < 0 then
      return public.rpc_error('VALIDATION');
    end if;
  end if;
  if coalesce(p_paid_deposit_vnd, 0) > 0 then
    v_deposit := p_paid_deposit_vnd;
  end if;
  if v_deposit > v_total then
    return public.rpc_error('VALIDATION');
  end if;
  v_status := case when coalesce(p_paid_deposit_vnd, 0) > 0 or v_deposit = 0 then 'confirmed'
                   else 'awaiting_deposit' end;

  begin
    if p_client_id is not null then
      select * into v_client from public.clients
       where id = p_client_id and owner_id = v_uid and deleted_at is null;
      if not found then
        return public.rpc_error('NOT_FOUND');
      end if;
    else
      insert into public.clients (owner_id, name, phone, zalo, email)
      values (v_uid, btrim(p_client ->> 'name'), p_client ->> 'phone',
              nullif(btrim(p_client ->> 'zalo'), ''), nullif(btrim(p_client ->> 'email'), ''))
      on conflict (owner_id, phone) do nothing;
      select * into v_client from public.clients where owner_id = v_uid and phone = p_client ->> 'phone';
      if not found then
        return public.rpc_error('VALIDATION');
      end if;
    end if;

    insert into public.bookings (
      owner_id, client_id, client_name, client_phone, package_id, package_name, total_vnd, deposit_vnd,
      starts_at, ends_at, location, note, status, source)
    values (
      v_uid, v_client.id, v_client.name, v_client.phone, v_pkg.id, v_name, v_total, v_deposit,
      p_starts_at, p_starts_at + make_interval(mins => v_duration),
      nullif(btrim(p_location), ''), nullif(btrim(p_note), ''), v_status, 'manual')
    returning * into b;

    if coalesce(p_paid_deposit_vnd, 0) > 0 then
      insert into public.payments (booking_id, owner_id, kind, amount_vnd)
      values (b.id, v_uid, 'deposit', p_paid_deposit_vnd);
    end if;
    insert into public.booking_events (booking_id, owner_id, actor, event, to_status)
    values (b.id, v_uid, 'owner', 'created', v_status);
  exception
    when exclusion_violation then return public.rpc_error('SLOT_TAKEN');
    when check_violation or not_null_violation or invalid_text_representation then
      return public.rpc_error('VALIDATION');
  end;

  return jsonb_build_object('ok', true, 'bookingId', b.id, 'publicToken', b.public_token, 'status', v_status);
end $$;

revoke all on function public.owner_create_manual_booking(uuid, jsonb, uuid, jsonb, timestamptz, bigint, text, text) from public;
