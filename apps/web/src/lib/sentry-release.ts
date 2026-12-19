/**
 * Chuỗi `release` của Sentry (NFR-OBS-02), tính lúc build: `SENTRY_RELEASE` tường minh, không có thì SHA commit
 * do host cấp, không có nữa thì undefined. Không phụ thuộc gói nào khác để `next.config.ts` import được.
 */
const COMMIT_SHA_KEYS = ['CF_PAGES_COMMIT_SHA', 'VERCEL_GIT_COMMIT_SHA', 'GITHUB_SHA'] as const;

export function resolveSentryRelease(
  source: Record<string, string | undefined>,
): string | undefined {
  for (const key of ['SENTRY_RELEASE', ...COMMIT_SHA_KEYS]) {
    const value = source[key]?.trim();
    if (value) return value;
  }
  return undefined;
}
