/**
 * Hằng nghiệp vụ dùng chung (docs/28 §2.19, §5.2). Bản SQL nằm ở `public.internal_trust_param`
 * (migration 20261219000013_customer_trust.sql); đổi một nơi phải đổi nơi kia — `trust.test.ts` kiểm hai bản khớp.
 */

/** Bậc tin cậy khách (D21). */
export const TRUST_LEVELS = ['new', 'returning', 'trusted', 'restricted'] as const;
export type TrustLevel = (typeof TRUST_LEVELS)[number];

/** `trusted`: số buổi hoàn thành (thợ đã xác minh) tối thiểu. */
export const TRUST_MIN_COMPLETED = 5;
/** `trusted`: số thợ khác nhau tối thiểu. */
export const TRUST_MIN_DISTINCT_OWNERS = 3;
/** `trusted`: tuổi tài khoản tối thiểu (ngày). */
export const TRUST_MIN_ACCOUNT_DAYS = 30;
/** `trusted`: trong chừng này ngày gần nhất 0 no_show và 0 lịch hết hạn sau khi đã báo chuyển cọc. */
export const TRUST_CLEAN_DAYS = 180;
/** `restricted`: cửa sổ xét (ngày). */
export const RESTRICT_WINDOW_DAYS = 90;
export const RESTRICT_MIN_NO_SHOW = 2;
export const RESTRICT_MIN_EXPIRED_STREAK = 3;
export const RESTRICT_MIN_BLOCKING_OWNERS = 2;
/** Khách `new`: tối đa chừng này lịch đang chờ (duyệt hoặc cọc) trên toàn app. `restricted` cũng 1. */
export const TRUST_HOLD_LIMIT_NEW = 1;

/** D7: tối đa lịch chờ cọc còn hạn trên toàn app cho một tài khoản (bậc returning/trusted). */
export const HOLD_LIMIT_PER_ACCOUNT = 3;
/** Lịch `pending_confirmation` do bậc new/restricted hết hạn nếu thợ chưa duyệt (giờ). */
export const APPROVAL_TTL_HOURS = 48;
/** Nhắc thợ duyệt sau chừng này giờ. */
export const APPROVAL_REMINDER_HOURS = 24;
/** D7: tài khoản mới hơn chừng này phút chưa được giữ lịch. */
export const CUSTOMER_MIN_ACCOUNT_AGE_MINUTES = 10;
/** Giới hạn tốc độ `customer_create_booking` theo tài khoản (thay captcha, Q6). */
export const CUSTOMER_BOOKING_RATE_LIMIT = { limit: 10, windowSeconds: 3600 } as const;

/** Đánh giá (docs/28 §2.12, BR-66/67): điểm trung bình chỉ hiện khi đủ chừng này đánh giá. */
export const RATING_MIN_COUNT = 3;
/** Khiếu nại hành động kiểm duyệt trong chừng này ngày (BR-72). */
export const APPEAL_WINDOW_DAYS = 14;
/** Tự ẩn khi báo cáo S2 từ chừng này nguồn độc lập trong 24 giờ (X23). */
export const AUTO_HIDE_S2_SOURCES = 3;
/** Giới hạn báo cáo/ngày/tài khoản khách, đánh giá/ngày. */
export const CUSTOMER_REPORT_DAILY_LIMIT = 10;
export const CUSTOMER_REVIEW_DAILY_LIMIT = 10;
/** Xác minh tài khoản nhận cọc: thời hạn xác minh lại sau khi đổi tên chủ tài khoản (ngày). */
export const VERIFICATION_RECHECK_DAYS = 14;

/** Khám phá (docs/28 §4.2, BR-74): phiên bản cách xếp hạng; khớp khoá `rankingVersion` do `public_search_photographers` trả về. */
export const RANKING_VERSION = 'a6-v1';
/** Điều khoản hai phía hiện hành: `profiles.terms_version >= ` giá trị này mới đạt `TERMS_ACCEPTED` (docs/28 §2.6.1; khớp `discovery_blockers`). */
export const TERMS_TWO_SIDED_VERSION = '2026-12';
/** Khám phá: trần phân trang (10 trang × 20 = 200) và trần tổng số (docs/28 §4.2, §4.6). */
export const DISCOVERY_MAX_PAGES = 10;
export const DISCOVERY_COUNT_CAP = 200;
/** Khám phá: số ảnh mẫu tối thiểu (không tính bìa) để được hiện (docs/28 §2.6.1). */
export const DISCOVERY_MIN_SAMPLES = 6;
