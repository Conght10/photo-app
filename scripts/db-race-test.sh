#!/usr/bin/env bash
# Test đồng thời (docs/08-testing.md): N kết nối song song cùng đặt MỘT giờ cho thợ demo (seed).
# Kỳ vọng: đúng 1 thành công, còn lại SLOT_TAKEN, DB chỉ có 1 booking. Cần `pnpm db:start` + seed.
set -u
N=${1:-20}
DB=$(docker ps --format '{{.Names}}' | grep -E '^supabase_db_' | head -1)
if [ -z "$DB" ]; then echo "Supabase local chưa chạy (pnpm db:start)"; exit 2; fi

psql_db() { docker exec "$DB" psql -U postgres -d postgres -qtAc "$1"; }

SLOT="(date_trunc('week', now() at time zone 'Asia/Ho_Chi_Minh') + interval '14 days 8 hours') at time zone 'Asia/Ho_Chi_Minh'"
PKG="(select id from public.packages where name = 'Chân dung ngoài trời' limit 1)"
CLEANUP="
  delete from public.notifications_outbox
   where (payload ->> 'bookingId')::uuid in (select id from public.bookings where privacy_version = 'race');
  set app.allow_purge = 'on';
  delete from public.bookings where privacy_version = 'race';
  delete from public.clients where name like 'Race %';"

psql_db "$CLEANUP" >/dev/null
OUT=$(mktemp -d)
for i in $(seq 1 "$N"); do
  phone=$(printf '+8490777%04d' "$i")
  docker exec "$DB" psql -U postgres -d postgres -tAc \
    "select public.public_create_booking('demo-photographer', $PKG, $SLOT,
       jsonb_build_object('name','Race $i','phone','$phone'), null, null, 'race') ->> 'error'" \
    > "$OUT/$i.txt" 2>&1 &
done
wait

ok=0; taken=0; other=0
for f in "$OUT"/*.txt; do
  r=$(tr -d '[:space:]' < "$f")
  case "$r" in
    "") ok=$((ok + 1)) ;;
    SLOT_TAKEN) taken=$((taken + 1)) ;;
    *) other=$((other + 1)); echo "unexpected: $r" ;;
  esac
done
rows=$(psql_db "select count(*) from public.bookings where privacy_version = 'race' and status = 'awaiting_deposit'" | tr -d '[:space:]')
echo "requests=$N ok=$ok slot_taken=$taken other=$other rows_in_db=$rows"

psql_db "$CLEANUP" >/dev/null
rm -rf "$OUT"
[ "$ok" -eq 1 ] && [ "$other" -eq 0 ] && [ "$rows" -eq 1 ]
