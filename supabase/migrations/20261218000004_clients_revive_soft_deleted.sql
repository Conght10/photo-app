-- A3: khách đã xoá mềm (clients.deleted_at) bị "gắn lại" khi có lịch mới cùng SĐT.
-- Nguyên nhân: unique (owner_id, phone) vẫn tính cả dòng đã xoá mềm. owner_create_manual_booking và
-- public_create_booking chèn `on conflict (owner_id, phone) do nothing` rồi chọn khách theo SĐT, nên
-- lịch mới trỏ vào khách ẩn (không hiện ở danh sách, không xoá/sửa được từ app).
--
-- Cách sửa: trigger BEFORE INSERT trên clients. Gặp dòng cùng (owner_id, phone) đã xoá mềm thì HỒI SINH
-- dòng đó (deleted_at = null) bằng thông tin của lần nhập mới, rồi bỏ lần chèn. Chọn trigger thay vì viết
-- lại hai RPC lớn vì: (1) sửa một chỗ, phủ cả RPC thợ lẫn RPC công khai và mọi lần chèn trực tiếp sau này;
-- (2) giữ nguyên thân/quyền hai RPC đã merge. Khi có dòng được hồi sinh, `insert ... on conflict do nothing`
-- không đụng unique, `returning` rỗng và RPC chọn lại theo SĐT sẽ thấy dòng đã hồi sinh.
-- Dữ liệu cũ của khách đã xoá (ghi chú riêng) KHÔNG được khôi phục: coi như khách mới (docs/15 — xoá là xoá);
-- tên, zalo, email lấy từ lần nhập mới. Lịch cũ gắn client_id này giữ nguyên snapshot tên/SĐT trên booking.
-- Khách chưa xoá mềm: không đổi gì (BR-10, không ghi đè hồ sơ).
--
-- Trigger là SECURITY INVOKER có chủ ý: UPDATE bên trong chịu RLS (clients_owner). DEFINER sẽ cho người dùng
-- bất kỳ hồi sinh khách của thợ khác, vì BEFORE trigger chạy trước kiểm tra WITH CHECK của INSERT.
-- Trong RPC (SECURITY DEFINER, chủ bảng) RLS không áp, nên vẫn hoạt động.
-- Hàm vẫn đặt search_path cố định theo CLAUDE.md §3.

create function public.clients_revive_deleted() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  update public.clients
     set name = new.name, zalo = new.zalo, email = new.email, note = null, deleted_at = null
   where owner_id = new.owner_id and phone = new.phone and deleted_at is not null;
  if found then
    return null; -- đã hồi sinh dòng cũ, bỏ lần chèn
  end if;
  return new;
end $$;

revoke all on function public.clients_revive_deleted() from public;

create trigger clients_revive_deleted before insert on public.clients
  for each row execute function public.clients_revive_deleted();
