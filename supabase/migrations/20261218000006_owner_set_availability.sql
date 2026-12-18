-- Tồn sau 3A: setAvailability phía app xoá rồi chèn lại bằng hai lệnh riêng → lỗi giữa chừng làm mất giờ rảnh.
-- RPC này thay toàn bộ giờ rảnh của thợ trong MỘT giao dịch (một lần gọi hàm = một transaction):
-- dữ liệu sai thì trả VALIDATION và giờ rảnh cũ giữ nguyên.
-- p_rules: mảng jsonb [{ "weekday": 0..6 (0 = Chủ nhật), "start": "HH:MM", "end": "HH:MM" }, ...]
-- (mảng rỗng = xoá hết). Kiểm tra khớp validateAvailability phía app và CHECK của bảng:
-- giờ HH:MM hợp lệ, end > start, các khoảng cùng thứ không chồng nhau (chạm nhau được).
-- Đặt tối đa 56 khoảng (8 khoảng/ngày) để chặn payload lớn.
create function public.owner_set_availability(p_rules jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  r jsonb;
  v_start text;
  v_end text;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if p_rules is null or jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) > 56 then
    return public.rpc_error('VALIDATION');
  end if;

  for r in select * from jsonb_array_elements(p_rules) loop
    if jsonb_typeof(r) <> 'object'
       or jsonb_typeof(r -> 'weekday') <> 'number'
       or jsonb_typeof(r -> 'start') <> 'string'
       or jsonb_typeof(r -> 'end') <> 'string' then
      return public.rpc_error('VALIDATION');
    end if;
    v_start := r ->> 'start';
    v_end := r ->> 'end';
    if (r ->> 'weekday') !~ '^[0-6]$'
       or v_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or v_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or v_end <= v_start then
      return public.rpc_error('VALIDATION');
    end if;
  end loop;

  -- chồng giờ: hai khoảng cùng thứ mà a.start < b.end và b.start < a.end
  if exists (
    select 1 from jsonb_array_elements(p_rules) with ordinality as a(v, i)
      join jsonb_array_elements(p_rules) with ordinality as b(v, i)
        on a.v ->> 'weekday' = b.v ->> 'weekday' and a.i < b.i
       and a.v ->> 'start' < b.v ->> 'end' and b.v ->> 'start' < a.v ->> 'end'
  ) then
    return public.rpc_error('VALIDATION');
  end if;

  delete from public.availability_rules where owner_id = v_uid;
  insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select v_uid, x.weekday, x."start"::time, x."end"::time
    from jsonb_to_recordset(p_rules) as x(weekday int, "start" text, "end" text);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.owner_set_availability(jsonb) from public;
grant execute on function public.owner_set_availability(jsonb) to authenticated;
