import type { BookingDraft } from '@/features/customer/booking-form';
import { emptyDraft } from '@/features/customer/booking-form';

/**
 * Nháp đặt lịch (K3) giữ qua lần tắt app — CHỈ gói, ngày giờ, slug. Không SĐT/Zalo/tên/địa điểm/ghi chú
 * (CLAUDE.md §3: không lưu dữ liệu liên hệ ngoài nơi cần). Hết hạn sau 24 giờ; giờ đã qua thì bỏ giờ.
 * Phần lõi nhận backend + đồng hồ qua tham số để test không cần thiết bị.
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type DraftBackend = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export const DRAFT_KEY = 'shotbook.booking_draft';
export const DRAFT_TTL_MS = 24 * 3_600_000;

type Stored = {
  v: 1;
  slug: string;
  packageId: string | null;
  date: string | null;
  startsAt: string | null;
  savedAt: number;
};

const isStored = (x: unknown): x is Stored => {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    o['v'] === 1 &&
    typeof o['slug'] === 'string' &&
    (o['packageId'] === null || typeof o['packageId'] === 'string') &&
    (o['date'] === null || (typeof o['date'] === 'string' && DATE_RE.test(o['date']))) &&
    (o['startsAt'] === null || typeof o['startsAt'] === 'string') &&
    typeof o['savedAt'] === 'number'
  );
};

export function createDraftPersist(backend: DraftBackend, now: () => number = Date.now) {
  const remove = async () => {
    try {
      await backend.remove(DRAFT_KEY);
    } catch {
      // không xoá được → hết hạn 24 giờ sẽ tự bỏ
    }
  };
  return {
    async save(draft: BookingDraft): Promise<void> {
      const stored: Stored = {
        v: 1,
        slug: draft.slug,
        packageId: draft.packageId,
        date: draft.date,
        startsAt: draft.startsAt,
        savedAt: now(),
      };
      try {
        await backend.set(DRAFT_KEY, JSON.stringify(stored));
      } catch {
        // nháp chỉ là tiện ích: lỗi ghi thì thôi
      }
    },
    /** Nháp của đúng thợ `slug` còn hạn; ngược lại `null` (và dọn bản hết hạn). */
    async restore(slug: string): Promise<BookingDraft | null> {
      try {
        const raw = await backend.get(DRAFT_KEY);
        if (raw === null) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isStored(parsed) || now() - parsed.savedAt > DRAFT_TTL_MS || parsed.savedAt > now()) {
          await remove();
          return null;
        }
        if (parsed.slug !== slug) return null;
        const past = parsed.startsAt !== null && Date.parse(parsed.startsAt) <= now();
        const keepTime = parsed.startsAt !== null && !Number.isNaN(Date.parse(parsed.startsAt)) && !past;
        return {
          ...emptyDraft(slug, parsed.packageId),
          date: keepTime ? (parsed.date as BookingDraft['date']) : null,
          startsAt: keepTime ? parsed.startsAt : null,
        };
      } catch {
        await remove();
        return null;
      }
    },
    clear: remove,
  };
}
