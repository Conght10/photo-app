-- Bước C2 `avatar_url_lockdown` (docs/28 §2.16, §9.1 C2; P28-43; A7): thợ không còn ghi trực tiếp profiles.avatar_url.
-- avatar_url chỉ do hệ thống suy diễn từ ảnh avatar đã duyệt (owner_set_avatar, admin_decide_media, owner_delete_media — DEFINER).
-- Không cần cờ chuyển tiếp: ADR-025, chưa phát hành bản app nào; app thợ (apps/mobile) không ghi cột này (kiểm bằng grep, P6a).
revoke update (avatar_url) on public.profiles from authenticated;
comment on column public.profiles.avatar_url is
  'Đường dẫn trong portfolio-public của avatar đã duyệt (suy diễn bởi hệ thống); thợ không ghi trực tiếp (C2).';
