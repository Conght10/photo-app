'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Khoảng tải lại khi khách đang mở trang (thợ có thể xác nhận bất cứ lúc nào). */
export const LIVE_REFRESH_MS = 20_000;

/**
 * W4: tự tải lại dữ liệu server khi booking còn chờ thợ (chờ cọc / chờ duyệt), để khách thấy
 * "đã xác nhận" hoặc "hết hạn" mà không phải tự tải lại trang. Chỉ chạy khi tab đang hiện;
 * quay lại tab thì tải ngay; tới hạn giữ chỗ thì tải đúng lúc. Không hiển thị gì.
 */
export function LiveRefresh({ holdExpiresAt }: { holdExpiresAt: string | null }) {
  const router = useRouter();

  useEffect(() => {
    const visible = () => document.visibilityState === 'visible';
    const reload = () => {
      if (visible()) router.refresh();
    };
    const timer = window.setInterval(reload, LIVE_REFRESH_MS);
    const onVisibility = () => reload();
    document.addEventListener('visibilitychange', onVisibility);

    let expiryTimer: number | undefined;
    if (holdExpiresAt) {
      const wait = new Date(holdExpiresAt).getTime() - Date.now() + 1_000;
      // setTimeout tối đa ~24,8 ngày; hold dài hơn thì để vòng định kỳ lo.
      if (wait > 0 && wait < 2_000_000_000) expiryTimer = window.setTimeout(reload, wait);
    }

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(expiryTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [router, holdExpiresAt]);

  return null;
}
