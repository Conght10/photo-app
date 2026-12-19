/**
 * Tiện ích chỉ dùng cho integration test (*.it.test.ts) với Supabase local — không import từ app.
 */
import type { Database } from '@shotbook/shared';
import { execFileSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const itEnv = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  mailpit: process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324',
  /** Web đang chạy (next start) với key test Turnstile — cho test vòng cọc qua HTTP thật. */
  webUrl: process.env.WEB_URL ?? '',
};

/** Đọc mã OTP mới nhất gửi tới email từ Mailpit local. */
export async function latestCode(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(
      `${itEnv.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    const list = (await res.json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${itEnv.mailpit}/api/v1/message/${id}`)).json()) as {
        Text: string;
      };
      const code = /\b(\d{6})\b/.exec(msg.Text)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('OTP email not found');
}

/** Đăng nhập OTP thật bằng email mới, trả client đã có phiên. */
export async function signInNewOwner(prefix: string): Promise<SupabaseClient<Database>> {
  const db = createClient<Database>(itEnv.url, itEnv.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = `${prefix}-${Date.now().toString(36)}@example.com`;
  const sent = await db.auth.signInWithOtp({ email });
  if (sent.error) throw new Error(sent.error.message);
  const code = await latestCode(email);
  const verified = await db.auth.verifyOtp({ email, token: code, type: 'email' });
  if (verified.error) throw new Error(verified.error.message);
  return db;
}

/**
 * Lùi `created_at` của tài khoản để qua rào "tài khoản mới < 10 phút chưa được giữ lịch" (D7) mà không phải chờ.
 * Chỉ chạy được khi có Docker + container DB local (mặc định `supabase_db_shotbook`, đổi bằng IT_DB_CONTAINER).
 */
/** Chạy SQL bằng quyền postgres trong container DB local (chỉ cho test: cần Docker). */
export function runSql(sql: string): void {
  const container = process.env.IT_DB_CONTAINER ?? 'supabase_db_shotbook';
  execFileSync('docker', ['exec', container, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql]);
}

const UUID = /^[0-9a-f-]{36}$/;

export function backdateAccount(userId: string, minutes = 30): void {
  if (!UUID.test(userId)) throw new Error('bad user id');
  runSql(
    `update auth.users set created_at = now() - interval '${Math.floor(minutes)} minutes' where id = '${userId}'`,
  );
}

/** Lùi `customer_profiles.created_at` để qua tín hiệu rủi ro "tài khoản < 7 ngày" (BR-70) → đánh giá hiện ngay, không bị `held`. */
export function backdateCustomerProfile(userId: string, days = 10): void {
  if (!UUID.test(userId)) throw new Error('bad user id');
  runSql(`update customer_profiles set created_at = now() - interval '${Math.floor(days)} days' where id = '${userId}'`);
}

/**
 * Đưa một lịch thành "đã chụp xong và thợ đã chốt" cách đây `daysAgo` ngày (tắt trigger bằng replica role: test không
 * thể chờ giờ thật). Giữ nguyên `source = 'app'`, `customer_id`.
 */
export function makeBookingCompleted(bookingId: string, daysAgo = 3): void {
  if (!UUID.test(bookingId)) throw new Error('bad booking id');
  runSql(
    `begin; set local session_replication_role = replica; update bookings set status = 'completed', ` +
      `starts_at = now() - interval '${Math.floor(daysAgo)} days', ends_at = now() - interval '${Math.floor(daysAgo)} days' + interval '2 hours', ` +
      `confirmed_at = now() - interval '${Math.floor(daysAgo) + 1} days', completed_at = now() - interval '${Math.floor(daysAgo)} days', ` +
      `hold_expires_at = null where id = '${bookingId}'; commit;`,
  );
}
