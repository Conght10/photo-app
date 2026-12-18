#!/usr/bin/env bash
# Thiết lập gửi push trên Supabase local (docs/16 §5.3). Chạy lại sau mỗi `pnpm db:reset` (Vault bị xoá).
#  - Sinh NOTIFY_SECRET ngẫu nhiên, ghi supabase/functions/.env (gitignored).
#  - Lưu notify_url + notify_secret vào Vault để trigger/cron gọi được Edge Function `notify`.
# Tuỳ chọn: EXPO_PUSH_URL=... (vd. máy chủ Expo giả khi test), EXPO_ACCESS_TOKEN=...
set -eu
DB=$(docker ps --format '{{.Names}}' | grep -E '^supabase_db_' | head -1)
KONG=$(docker ps --format '{{.Names}}' | grep -E '^supabase_kong_' | head -1)
if [ -z "$DB" ] || [ -z "$KONG" ]; then echo "Supabase local chưa chạy (pnpm db:start)"; exit 2; fi

ENV_FILE="supabase/functions/.env"
MEDIA_SECRET=$(grep -E '^MEDIA_SECRET=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ -z "$MEDIA_SECRET" ]; then MEDIA_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"); fi
SECRET=$(grep -E '^NOTIFY_SECRET=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ -z "$SECRET" ]; then SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"); fi
{
  echo "# Local only — sinh bởi scripts/push-local-setup.sh. Không commit."
  echo "NOTIFY_SECRET=$SECRET"
  echo "MEDIA_SECRET=$MEDIA_SECRET"
  echo "EXPO_PUSH_URL=${EXPO_PUSH_URL:-https://exp.host/--/api/v2/push/send}"
  echo "EXPO_ACCESS_TOKEN=${EXPO_ACCESS_TOKEN:-}"
} > "$ENV_FILE"

URL="http://${KONG}:8000/functions/v1/notify"
MEDIA_URL="http://${KONG}:8000/functions/v1/media-process"
GC_URL="http://${KONG}:8000/functions/v1/media-gc"
docker exec -i "$DB" psql -U postgres -d postgres -qtA -v url="$URL" -v secret="$SECRET" -v murl="$MEDIA_URL" -v gurl="$GC_URL" -v msecret="$MEDIA_SECRET" >/dev/null <<'SQL'
delete from vault.secrets where name in ('notify_url', 'notify_secret', 'media_process_url', 'media_gc_url', 'media_secret');
select vault.create_secret(:'url', 'notify_url');
select vault.create_secret(:'secret', 'notify_secret');
select vault.create_secret(:'murl', 'media_process_url');
select vault.create_secret(:'gurl', 'media_gc_url');
select vault.create_secret(:'msecret', 'media_secret');
SQL
echo "Đã ghi $ENV_FILE và Vault (notify_url = $URL; media_process_url = $MEDIA_URL)."
echo "Chạy Edge Function: pnpm exec supabase functions serve --env-file $ENV_FILE"
