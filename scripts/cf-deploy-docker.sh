#!/usr/bin/env bash
# Deploy web staging lên Cloudflare từ Windows: OpenNext không build được trên Windows (symlink EPERM),
# nên build + deploy trong container Linux. Dùng token của `wrangler login` trên máy (mount thư mục config).
# Đọc .env.staging (gitignored) cho biến build và secret; không in giá trị. Xem apps/web/DEPLOY.md.
# Dùng: bash scripts/cf-deploy-docker.sh [--secrets]   (--secrets: đặt lại SUPABASE_SERVICE_ROLE_KEY,
#        RATE_LIMIT_HMAC_KEY, TURNSTILE_SECRET_KEY cho cả shotbook-web và shotbook-ops)
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel)
[ -f "$ROOT/.env.staging" ] || { echo "Thiếu .env.staging"; exit 2; }
WCFG="${APPDATA:-$HOME/.config}/xdg.config/.wrangler/config"
[ -d "$WCFG" ] || WCFG="$HOME/.config/.wrangler/config"
[ -f "$WCFG/default.toml" ] || { echo "Chưa wrangler login"; exit 2; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git -C "$ROOT" archive --format=tar -o "$TMP/src.tar" HEAD
cp "$ROOT/.env.staging" "$TMP/env.staging"
SECRETS=${1:-}
cat > "$TMP/run.sh" <<SH
set -e
mkdir -p /work && cd /work && tar -xf /in/src.tar && cp /in/env.staging .env.staging
corepack enable >/dev/null 2>&1
pnpm install --frozen-lockfile >/tmp/install.log 2>&1 || { tail -30 /tmp/install.log; exit 1; }
cd apps/web && pnpm cf:build >/tmp/build.log 2>&1 || { tail -40 /tmp/build.log; exit 1; }
pnpm exec wrangler deploy 2>&1 | grep -E "Total Upload|https://|rror" || true
pnpm exec wrangler deploy --env ops 2>&1 | grep -E "Total Upload|https://|rror" || true
if [ "$SECRETS" = "--secrets" ]; then
  get() { grep -E "^\$1=" /work/.env.staging | cut -d= -f2-; }
  for n in SUPABASE_SERVICE_ROLE_KEY RATE_LIMIT_HMAC_KEY TURNSTILE_SECRET_KEY; do
    for e in "" "--env ops"; do printf '%s' "\$(get \$n)" | pnpm exec wrangler secret put \$n \$e 2>&1 | grep -E "Success|rror" || true; done
  done
fi
rm -f /work/.env.staging
SH
winpath() { command -v cygpath >/dev/null && cygpath -m "$1" || echo "$1"; }
MSYS_NO_PATHCONV=1 docker run --rm -v "$(winpath "$TMP"):/in" -v "$(winpath "$WCFG"):/root/.config/.wrangler/config" node:22-bookworm bash /in/run.sh
