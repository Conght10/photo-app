-- L1 (docs/21 §10): profiles.avatar_url nhận chuỗi bất kỳ (kể cả URL ngoài) và public_get_profile trả nguyên
-- → ảnh chưa kiểm duyệt + theo dõi người xem qua URL ngoài.
-- Cách chọn (ít phá vỡ nhất, không đổi tên cột/RPC/grant): từ nay `avatar_url` chỉ được là NULL hoặc một
-- ĐƯỜNG DẪN đối tượng trong Storage của chính dự án (vd. "<owner>/<media>/avatar.webp"), không có scheme/host.
-- Phía đọc ghép đường dẫn với bucket công khai của dự án; một URL ngoài không thể lọt vào DB nên
-- public_get_profile không bao giờ trả được URL ngoài. Lộ trình dài hạn (docs/28 C2: thu quyền UPDATE cột,
-- suy diễn từ portfolio_media đã duyệt) vẫn giữ nguyên, migration này chỉ chặn lỗ hổng ngay bây giờ.
-- Dữ liệu cũ: giá trị không hợp lệ (URL đầy đủ, "//", "..", ký tự lạ) bị đặt NULL — an toàn hơn giữ lại.
-- (Mã nguồn hiện không ghi avatar_url; web chỉ đọc qua public_get_profile.)

update public.profiles
   set avatar_url = null
 where avatar_url is not null
   and not (avatar_url ~ '^[A-Za-z0-9][A-Za-z0-9_./-]*$'
            and avatar_url !~ '\.\.' and avatar_url !~ '//'
            and char_length(avatar_url) <= 300);

alter table public.profiles
  add constraint profiles_avatar_path_only check (
    avatar_url is null
    or (avatar_url ~ '^[A-Za-z0-9][A-Za-z0-9_./-]*$'
        and avatar_url !~ '\.\.' and avatar_url !~ '//'
        and char_length(avatar_url) <= 300)
  );

comment on column public.profiles.avatar_url is
  'NULL hoặc đường dẫn đối tượng trong Storage của dự án (không scheme/host, không ".." hay "//"); L1.';
