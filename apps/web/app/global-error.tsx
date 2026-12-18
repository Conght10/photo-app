'use client';

import { useEffect } from 'react';
import { layoutStrings } from '../src/strings/layout';

/** Lỗi ở layout gốc: báo Sentry (nếu bật) rồi hiện thông báo tối giản bằng tiếng Việt. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    void import('@sentry/nextjs').then((Sentry) => Sentry.captureException(error));
  }, [error]);

  return (
    <html lang="vi">
      <body>
        <p>{layoutStrings.globalError}</p>
      </body>
    </html>
  );
}
