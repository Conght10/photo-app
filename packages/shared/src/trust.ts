import {
  RESTRICT_MIN_BLOCKING_OWNERS,
  RESTRICT_MIN_EXPIRED_STREAK,
  RESTRICT_MIN_NO_SHOW,
  TRUST_MIN_ACCOUNT_DAYS,
  TRUST_MIN_COMPLETED,
  TRUST_MIN_DISTINCT_OWNERS,
  type TrustLevel,
} from './constants';

/**
 * Bậc tin cậy khách (docs/28 §2.19, BR-75..BR-79). Bản SQL `customer_trust_level` là nguồn quyết định;
 * hàm này cùng logic, dùng để test và để app hiển thị điều kiện lên bậc. Chỉ nhận số đếm đã tính sẵn
 * (không phụ thuộc DB/React).
 */
export type TrustInput = {
  /** Số buổi `completed` hợp lệ (BR-75/76: app, thợ đã xác minh, không cùng SĐT/thiết bị với thợ). */
  completedCount: number;
  distinctOwners: number;
  accountDays: number;
  hasPhone: boolean;
  /** `no_show` trong RESTRICT_WINDOW_DAYS. */
  noShowsInRestrictWindow: number;
  /** Ba lịch app gần nhất (bỏ cancelled) trong cửa sổ đều `expired`. */
  expiredStreak: number;
  /** Số thợ khác nhau đang chặn khách trong cửa sổ. */
  blockingOwners: number;
  /** `moderation_actions.kind = 'restrict_customer'` đang hiệu lực (kể cả theo SĐT trùng). */
  restrictedByOperator: boolean;
  /** `no_show` hoặc hết hạn sau khi báo chuyển cọc trong TRUST_CLEAN_DAYS. */
  hasBlemishInCleanWindow: boolean;
  /** Số buổi `completed` với chính thợ đang xét (ngoại lệ khách cũ); 0/undefined khi không xét thợ cụ thể. */
  completedWithThisOwner?: number;
};

export function computeTrustLevel(i: TrustInput): TrustLevel {
  if (
    i.noShowsInRestrictWindow >= RESTRICT_MIN_NO_SHOW ||
    i.expiredStreak >= RESTRICT_MIN_EXPIRED_STREAK ||
    i.blockingOwners >= RESTRICT_MIN_BLOCKING_OWNERS ||
    i.restrictedByOperator
  ) {
    return 'restricted';
  }
  if (
    i.completedCount >= TRUST_MIN_COMPLETED &&
    i.distinctOwners >= TRUST_MIN_DISTINCT_OWNERS &&
    i.accountDays >= TRUST_MIN_ACCOUNT_DAYS &&
    i.hasPhone &&
    !i.hasBlemishInCleanWindow
  ) {
    return 'trusted';
  }
  if ((i.completedWithThisOwner ?? 0) > 0 || i.completedCount >= 1) return 'returning';
  return 'new';
}

export type TrustProgress = {
  completed: { have: number; need: number };
  distinctOwners: { have: number; need: number };
  accountDays: { have: number; need: number };
};

/** Điều kiện lên bậc Tin cậy cho màn Tài khoản (BR-78). `null` khi đã `trusted`/`restricted`. */
export function trustProgress(
  level: TrustLevel,
  have: { completed: number; distinctOwners: number; accountDays: number },
): TrustProgress | null {
  if (level === 'trusted' || level === 'restricted') return null;
  return {
    completed: { have: have.completed, need: TRUST_MIN_COMPLETED },
    distinctOwners: { have: have.distinctOwners, need: TRUST_MIN_DISTINCT_OWNERS },
    accountDays: { have: have.accountDays, need: TRUST_MIN_ACCOUNT_DAYS },
  };
}

/** Lịch mới của khách bậc này có vào "Chờ thợ duyệt" bất kể cọc không (đường app, §5.2). */
export function forcesApproval(level: TrustLevel): boolean {
  return level === 'new' || level === 'restricted';
}

/** Nhãn thợ thấy (BR-78): chỉ nhãn + số buổi, không tên thợ khác. */
export type OwnerTrustLabel = { level: TrustLevel; completedCount: number };
