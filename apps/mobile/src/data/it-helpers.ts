/**
 * Tiện ích chỉ dùng cho integration test (*.it.test.ts) với Supabase local — không import từ app.
 */
import type { Database } from '@shotbook/shared';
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
