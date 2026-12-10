'use client';

import { useEffect, useState } from 'react';
import { formatRemaining } from '../lib/countdown';
import { countdownStrings as s } from '../strings/countdown';

/**
 * Đếm ngược hạn giữ lịch. Chỉ tính sau khi mount để tránh lệch giữa server và trình duyệt
 * (hydration mismatch). Không đọc to mỗi giây cho trình đọc màn hình (aria-live="off").
 */
export function Countdown({ expiresAt }: { expiresAt: string }) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const target = new Date(expiresAt).getTime();
    const tick = () => setRemaining(Math.max(0, target - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (remaining === null) return null;
  const display = `(${s.remaining} ${formatRemaining(remaining)})`;
  return <span aria-live="off">{display}</span>;
}
