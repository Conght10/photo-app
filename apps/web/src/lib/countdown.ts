import { countdownStrings as s } from '../strings/countdown';

/** Thời gian còn lại → chuỗi dễ đọc. ≥ 1 ngày: "3 ngày 5 giờ"; < 1 ngày: "5:07:09". */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days} ${s.days} ${hours} ${s.hours}`;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
