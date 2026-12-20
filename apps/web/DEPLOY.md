# Deploy web lên Cloudflare Workers (OpenNext)

Hai Worker dùng CÙNG một bản build, chỉ khác biến: `shotbook-web` (web khách, mặc định) và `shotbook-ops` (`--env ops`, web vận hành).
Proxy tách theo header Host: request có Host == `OPS_HOST` chỉ thấy `/ops`, `/api/ops`; host khác thì `/ops` trả 404 (ADR-024).
Cấu hình ở `wrangler.jsonc`. Cần Node >= 22.13 và **Linux/macOS/WSL/CI** để build (OpenNext không build được trên Windows thuần: lỗi symlink EPERM).

## Việc làm một lần
1. Điền `shotbook-uat` thật trong `wrangler.jsonc` (cả hai khối `vars`): `NEXT_PUBLIC_APP_URL` = URL của `shotbook-web`, `OPS_HOST` = host của `shotbook-ops` (không có `https://`).
2. Tạo `.env.staging` ở gốc repo (đã gitignore) với MỌI biến build ở bảng dưới. Đừng để thiếu: Next sẽ rơi về `apps/web/.env.local` (Supabase local) cho biến thiếu.
3. `pnpm exec wrangler login` (hoặc đặt `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`).
4. Đặt secret cho từng Worker (nhập giá trị khi được hỏi, không dán vào chat/log):

```
cd apps/web
# Worker khách
pnpm exec wrangler secret put SUPABASE_SERVICE_ROLE_KEY
pnpm exec wrangler secret put RATE_LIMIT_HMAC_KEY      # >= 32 ký tự ngẫu nhiên
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY
# Worker vận hành (cùng giá trị)
pnpm exec wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env ops
pnpm exec wrangler secret put RATE_LIMIT_HMAC_KEY --env ops
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env ops
```
Lưu ý: secret chỉ đặt được sau khi Worker tồn tại; nếu báo chưa có, chạy `deploy:staging` một lần trước rồi đặt secret.

## Biến lúc BUILD và lúc CHẠY
| Biến | Khi nào | Nơi đặt |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | build (nhúng vào bundle) | `.env.staging` |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_RELEASE` | build (upload source map; có token mới upload) | `.env.staging` / CI |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OPS_HOST`, `PUBLIC_DISCOVERY_ENABLED`, `NEXT_PUBLIC_*` (bản đọc runtime) | chạy | `vars` trong `wrangler.jsonc` |
| `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_HMAC_KEY`, `TURNSTILE_SECRET_KEY` | chạy (bí mật) | `wrangler secret put` |

`SENTRY_AUTH_TOKEN` chỉ dùng lúc build, KHÔNG đặt bằng `wrangler secret put`.

## Lệnh
- `pnpm --filter @shotbook/web cf:preview`: build + chạy thử local bằng workerd (đọc `.dev.vars` để ghi đè biến/secret local; `.dev.vars` đã gitignore, ví dụ `OPS_HOST=ops.localhost:8787`).
- Từ Windows: `bash scripts/cf-deploy-docker.sh [--secrets]` (build + deploy trong Docker, đã dùng cho staging 2026-12-20).
- `pnpm --filter @shotbook/web deploy:staging`: build bằng `.env.staging` rồi `wrangler deploy` cho `shotbook-web` và `shotbook-ops`.
- Kiểm tra không deploy: `pnpm exec wrangler deploy --dry-run [--env ops]` (sau khi build).

## Sau deploy
- `https://shotbook-web.shotbook-uat.workers.dev/` 200; `/ops` 404.
- `https://shotbook-ops.shotbook-uat.workers.dev/` chuyển về `/ops`; `/demo-photographer` 404.
- Thêm origin web vào Supabase Auth Redirect URLs và CORS nếu cần.

## Sang production sau này
Thêm khối `env.production` (và `env.production-ops`) trong `wrangler.jsonc` với tên Worker, `vars` và `routes` (domain riêng, `OPS_HOST` = domain ops) riêng; dùng `.env.production` khi build; đặt lại secret cho từng env (`--env production`); thêm script `deploy:production`. Bản build phải làm lại vì `NEXT_PUBLIC_*` nhúng lúc build. Cân nhắc R2 incremental cache (`open-next.config.ts`) nếu về sau dùng ISR/revalidate.

## Giới hạn cần biết
- Bundle hiện ~2,9 MB gzip, sát giới hạn 3 MB của gói Workers Free (gói Paid cho 10 MB). Theo dõi khi thêm thư viện.
- `proxy.ts` chạy dưới dạng Node middleware, OpenNext ghi là "experimental" cho Cloudflare; đã kiểm bằng preview (xem báo cáo P7a).
- Phiên bản: `@opennextjs/cloudflare` 1.20.20 hỗ trợ `next >=16.4.5` (đúng với 16.5.1). Bản 1.21.x yêu cầu `next >=16.5.2`; nên nâng Next lên 16.5.3 rồi nâng OpenNext.
