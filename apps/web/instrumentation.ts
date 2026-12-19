import * as Sentry from '@sentry/nextjs';
import { sentryDsn } from './src/lib/web-env';

/** Khởi tạo Sentry phía server/edge. Không có DSN thì các file config không làm gì (docs/02). */
export async function register(): Promise<void> {
  if (!sentryDsn()) return;
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./sentry.server.config');
  if (process.env.NEXT_RUNTIME === 'edge') await import('./sentry.edge.config');
}

export const onRequestError = Sentry.captureRequestError;
