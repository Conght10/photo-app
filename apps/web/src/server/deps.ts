import 'server-only';
import { parseWebServerEnv } from '@shotbook/shared';
import { createRpc } from './postgrest';
import type { PublicDeps } from './public-service';
import { createLimiter } from './rate-limit';
import { createTurnstileVerifier } from './turnstile';

/**
 * Phụ thuộc thật cho route/trang công khai. `service_role` chỉ sống ở đây (server) — không bao giờ
 * vào bundle client hay biến NEXT_PUBLIC_* (CLAUDE.md §3). Thiếu biến môi trường → dừng sớm (EnvError).
 */
let deps: PublicDeps | null = null;

export function publicDeps(): PublicDeps {
  if (deps) return deps;
  const env = parseWebServerEnv(process.env);
  const rpc = createRpc({ url: env.supabaseUrl, serviceKey: env.supabaseServiceRoleKey });
  deps = {
    rpc,
    storagePublicUrl: `${env.supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public`,
    verifyCaptcha: createTurnstileVerifier(env.turnstileSecretKey),
    limit: createLimiter(rpc, env.rateLimitHmacKey),
    now: () => new Date(),
  };
  return deps;
}
