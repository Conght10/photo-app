'use client';

import { useEffect } from 'react';
import { sentryDsn } from '../src/lib/web-env';
import { layoutStrings } from '../src/strings/layout';

/** Lỗi ở layout gốc: báo Sentry (nếu bật) rồi hiện thông báo tối giản bằng tiếng Việt. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (!sentryDsn()) return;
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
