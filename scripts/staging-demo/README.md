# Dữ liệu demo Khám phá (6 thợ mẫu)

CẢNH BÁO: **không bao giờ chạy cho production.** Chỉ local và staging (script từ chối URL không phải project staging đã khai báo).

Tạo 6 thợ `demo-*` (tên hiển thị "Demo · …", email `demo+N@shotbook.invalid`, bio "Hồ sơ mẫu để thử nghiệm, không phải thợ thật.") đủ điều kiện hiện trên Khám phá. Không có đánh giá, số liệu hay tài khoản ngân hàng thật (số TK `000000000N`).

```
node scripts/staging-demo/run.mjs seed    --target staging   # tạo/cập nhật (chạy lại an toàn)
node scripts/staging-demo/run.mjs verify  --target staging   # kiểm customer_search / discover_home / public_get_profile
node scripts/staging-demo/run.mjs cleanup --target staging   # dọn sạch user, dữ liệu và tệp Storage của thợ demo
```

`--target local`: Supabase local đang chạy (container `supabase_db_shotbook`). `staging`: đọc `.env.staging` (không in bí mật).

- Cần Docker (psql chạy trong container), `sharp` có sẵn trong `node_modules/.pnpm`.
- Ảnh gốc tải từ picsum.photos vào `DEMO_IMG_DIR` (mặc định thư mục tạm của phiên); không commit ảnh.
- Cleanup chỉ xoá user có email `demo+%@shotbook.invalid`, không đụng `demo-photographer` của seed local.
