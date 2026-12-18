#!/usr/bin/env bash
# Thêm (hoặc khôi phục / đổi vai trò) một operator cho web vận hành (ADR-024) qua RPC admin_add_operator bằng service_role.
#
#   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... \
#     bash scripts/ops-add-operator.sh <email|uuid> [admin|moderator] ["lý do"]
#
# - Người đó phải ĐÃ có tài khoản Supabase Auth (tạo ở Studio > Authentication > Add user, đặt mật khẩu mạnh).
# - Operator đầu tiên: không cần OPS_ACTOR_ID (chỉ chạy được khi chưa có operator nào còn hiệu lực, bắt buộc role admin).
# - Các lần sau: đặt OPS_ACTOR_ID=<uuid một admin còn hiệu lực>.
# - Khoá service_role chỉ đọc từ biến môi trường, không in ra, không đưa vào tham số dòng lệnh.
set -euo pipefail

target="${1:-}"
role="${2:-admin}"
reason="${3:-Bootstrap operator}"
if [[ -z "$target" ]]; then
  echo "Cách dùng: bash scripts/ops-add-operator.sh <email|uuid> [admin|moderator] [\"lý do\"]" >&2
  exit 2
fi
: "${SUPABASE_URL:?Thiếu SUPABASE_URL}"
: "${SUPABASE_SERVICE_ROLE_KEY:?Thiếu SUPABASE_SERVICE_ROLE_KEY}"

export OPS_TARGET="$target" OPS_ROLE="$role" OPS_REASON="$reason"
node --input-type=module - <<'NODE'
const url = process.env.SUPABASE_URL.replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const target = process.env.OPS_TARGET;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let userId = target;
if (!uuid.test(target)) {
  const res = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=1000`, { headers });
  if (!res.ok) { console.error(`Không tra được người dùng (HTTP ${res.status}).`); process.exit(1); }
  const { users = [] } = await res.json();
  const hit = users.find((u) => (u.email ?? '').toLowerCase() === target.toLowerCase());
  if (!hit) { console.error('Không có tài khoản Auth với email này. Tạo tài khoản trước.'); process.exit(1); }
  userId = hit.id;
}

const res = await fetch(`${url}/rest/v1/rpc/admin_add_operator`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    p_user_id: userId,
    p_role: process.env.OPS_ROLE,
    p_actor: process.env.OPS_ACTOR_ID || null,
    p_reason: process.env.OPS_REASON,
  }),
});
const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Thất bại (HTTP ${res.status}): ${body.message ?? 'lỗi RPC'}. Nếu đã có operator, đặt OPS_ACTOR_ID là uuid một admin.`);
  process.exit(1);
}
if (body.ok !== true) { console.error(`Không thực hiện được: ${body.error ?? 'UNKNOWN'}`); process.exit(1); }
console.log(`OK: ${userId} là ${body.role}. Người này cần đăng nhập ở web vận hành và thiết lập TOTP ngay lần đầu.`);
NODE
