import { webSentryOptions } from './src/lib/sentry-options';

/**
 * Sentry phía trình duyệt. Nạp động và chỉ khi có DSN (giá trị được nhúng lúc build) để trang khách
 * không tải thêm JS khi chưa bật Sentry (Zalo in-app browser, docs/17 §5). Không replay, không tracing mặc định.
 */
const options = webSentryOptions();
if (options) {
  void import('@sentry/nextjs').then((Sentry) => Sentry.init(options));
}
