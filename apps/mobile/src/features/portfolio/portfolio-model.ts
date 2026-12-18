import { canAppealMedia } from '@shotbook/shared';
import type { ContentStatus } from '@/ui/ContentStatusChip';
import type { ModerationNotice, PortfolioItem } from '@/data/portfolio-types';
import { portfolioStrings as s } from './strings';

/** Trạng thái chip của ảnh (UC-T03 bước 9). Ẩn bởi thợ hoặc vận hành → "Đang ẩn". */
export function contentStatusOf(m: PortfolioItem): ContentStatus {
  switch (m.status) {
    case 'approved':
      return m.hiddenByOwner || m.hiddenByOperator ? 'hidden' : 'approved';
    case 'rejected':
      return 'rejected';
    default:
      return 'pending';
  }
}

/** Dòng phụ dưới chip: đang tải/xử lý (chưa phải "đã duyệt") hoặc lý do từ chối chuẩn. */
export function reasonOf(m: PortfolioItem): string | undefined {
  if (m.status === 'uploading') return s.reason.uploading;
  if (m.status === 'processing') return s.reason.processing;
  if (m.status === 'rejected') return s.rejectReason(m.rejectCode);
  return undefined;
}

export type StatusFilter = 'all' | 'pending' | 'rejected' | 'hidden';

export function matchesStatus(m: PortfolioItem, f: StatusFilter): boolean {
  if (f === 'all') return true;
  const c = contentStatusOf(m);
  return f === 'pending' ? c === 'pending' : c === f;
}

/**
 * Chuyển ảnh `id` một bước trong danh sách ĐANG HIỆN (đã lọc) nhưng trả thứ tự của TOÀN BỘ ảnh
 * (owner_reorder_media nhận mọi id). Đổi chỗ với ảnh liền kề đang hiện; không có → giữ nguyên.
 */
export function moveInOrder(
  allIds: readonly string[],
  visibleIds: readonly string[],
  id: string,
  dir: -1 | 1,
): string[] {
  const vi = visibleIds.indexOf(id);
  const neighbour = visibleIds[vi + dir];
  if (vi < 0 || neighbour === undefined) return [...allIds];
  const next = [...allIds];
  const a = next.indexOf(id);
  const b = next.indexOf(neighbour);
  if (a < 0 || b < 0) return next;
  next[a] = neighbour;
  next[b] = id;
  return next;
}

/** Khiếu nại được khi: mã P01..P09, trong 14 ngày, chưa khiếu nại (BR-59). */
export function appealStateOf(
  m: PortfolioItem,
  notices: readonly ModerationNotice[],
  now: Date,
): 'available' | 'sent' | 'none' {
  const notice = notices.find((n) => n.noticeType === 'media' && n.subjectId === m.id);
  if (notice?.appealStatus) return 'sent';
  return canAppealMedia(m, false, now) ? 'available' : 'none';
}
