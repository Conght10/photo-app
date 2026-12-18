import { theme } from '@shotbook/shared';
import { Platform } from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';

export const color = {
  ...theme.color,
  white: '#FFFFFF',
  /** Alias cũ (ADR-016) trỏ về cặp trạng thái mới (ADR-019): dùng `color.status.*` cho code mới. */
  warningBg: theme.color.status.warning.bg,
  warningFg: theme.color.status.warning.fg,
  dangerBg: theme.color.status.danger.bg,
  dangerFg: theme.color.status.danger.fg,
  successBg: theme.color.status.success.bg,
  successFg: theme.color.status.success.fg,
  /** Banner thông tin = xám lá (ADR-023). */
  infoBg: theme.color.secondary,
  /** Tông ấm của thẻ E1 (khách báo đã chuyển) — Main/Booking.dc.html. Chữ ≥ 4.5:1 trên claimedCard.bg. */
  warm: {
    label: '#7A4A00',
    muted: '#6B5A45',
    body: '#5E5242',
    avatarBg: '#F3D9B8',
    avatarFg: '#6B3F00',
    button: '#F3EEE6',
    stripeA: '#E6A955',
    stripeB: '#F0C68A',
  },
  /** Nút "Tiếp tục với Google": theo hướng dẫn nhận diện của Google (viền xám, chữ gần đen). */
  google: { border: '#747775', text: '#1F1F1F' },
  /** Khung máy minh hoạ ở trang giới thiệu. */
  phoneFrame: '#1F2421',
  /** Nền avatar khách (xám lá) + chữ tóm tắt trên thanh kính. */
  inkTint: theme.color.secondary,
  summaryText: '#3A3F3B',
  /** Lớp phủ tối nhẹ phía sau hộp xác nhận / sheet. */
  scrim: 'rgba(20,20,20,0.35)',
  /** Nền toast (ink rêu đậm) — chữ trắng 14:1. */
  toastBg: theme.color.ink,
} as const;

export const { spacing, fontSize, radius, minTouch, layout, lineHeight, backdrop, motion, focusRing, size: controlSize } =
  theme;

/**
 * Bóng đổ cho thẻ/kính: iOS dùng shadow*, Android dùng elevation (không có màu bóng tím nhạt trên Android < 28,
 * nên elevation chỉ để tách lớp). Spread vào style: `{ ...shadows.card }`.
 */
function makeShadow(s: { color: string; x: number; y: number; blur: number }, elevation: number): ViewStyle {
  return Platform.select<ViewStyle>({
    android: { elevation },
    default: {
      shadowColor: s.color,
      shadowOffset: { width: s.x, height: s.y },
      shadowOpacity: 1,
      shadowRadius: s.blur / 2,
    },
  });
}
export const shadows = {
  /** Android: không elevation — bóng elevation lộ xuyên qua nền trong mờ thành khối sáng thụt vào trong thẻ. */
  card: makeShadow(theme.shadow.card, 0),
  /** Chỉ cho nền ĐẶC (không trong mờ). */
  cardOpaque: makeShadow(theme.shadow.card, 2),
  glass: makeShadow(theme.shadow.glass, 6),
  /** Mức 2: hộp xác nhận, sheet, toast. */
  overlay: makeShadow(theme.shadow.overlay, 12),
} as const;

/**
 * Hai họ font (ADR-020): Plus Jakarta Sans CHỈ cho eyebrow, titleTab, titlePushed, keyNumber (và chữ "Shotbook" nếu vẽ bằng text);
 * mọi vai trò khác dùng font hệ thống (SF Pro / Roboto) — không đặt fontFamily, chọn độ đậm bằng `fontWeight`.
 * Tên font Jakarta đã nạp trong app/_layout.tsx (useFonts). Trên Android `fontWeight` không chọn được file font tuỳ chỉnh,
 * nên preset display KHÔNG đặt fontWeight (mỗi độ đậm là một fontFamily riêng).
 */
export const fontFiles = {
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

/** Chiều cao thanh tiến độ (docs/20 §2.14): cọc 12, bước 8. */
export const progress = { deposit: 12, step: 8 } as const;

/** Preset chọn độ đậm cho font hệ thống (không đặt fontFamily). */
export const fonts = {
  regular: { fontWeight: '400' },
  medium: { fontWeight: '500' },
  semibold: { fontWeight: '600' },
  bold: { fontWeight: '700' },
  /** Jakarta ExtraBold cho số khoá/wordmark (ADR-020), không đặt fontWeight. */
  display: { fontFamily: fontFiles.extrabold, letterSpacing: -0.4 },
} satisfies Record<string, TextStyle>;

/** Họ Jakarta cho các vai trò display (không kèm fontWeight). */
const displayFont = {
  bold: { fontFamily: fontFiles.bold },
  extrabold: { fontFamily: fontFiles.extrabold, letterSpacing: -0.4 },
} satisfies Record<string, TextStyle>;

const em = (size: number, ratio: number) => Math.round(size * ratio * 100) / 100;

/** Một cỡ chữ = một vai trò (docs/19 §4 "Thang chữ"). Không dùng cỡ nào ngoài bảng này. */
const role = (family: TextStyle, size: number, line: number, extra: TextStyle = {}): TextStyle => ({
  ...family,
  fontSize: size,
  lineHeight: line,
  ...extra,
});
const ink900 = theme.color.neutral[900];
const muted = theme.color.neutral[600];
const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

const roles = {
  /** Trên tiêu đề màn hình: 12/16 · 700 · 0.08em · HOA · accent. */
  eyebrow: role(displayFont.bold, 12, 16, {
    letterSpacing: em(12, theme.letterSpacing.eyebrow),
    textTransform: 'uppercase',
    color: theme.color.accent,
  }),
  /** Tiêu đề gốc của tab (Hôm nay, Lịch, Khách, Hồ sơ): 30/36 · 800. */
  titleTab: role(displayFont.extrabold, 30, 36, {
    letterSpacing: em(30, theme.letterSpacing.display),
    color: ink900,
  }),
  /** Tiêu đề màn đẩy vào / thiết lập / đăng nhập: 26/32 · 800. */
  titlePushed: role(displayFont.extrabold, 26, 32, {
    letterSpacing: em(26, theme.letterSpacing.display),
    color: ink900,
  }),
  /** Số chính (tiền cọc, giờ chụp kế tiếp): 36/40 · 800 · tabular. Tối đa 1–2 chỗ mỗi màn. */
  keyNumber: role(displayFont.extrabold, 36, 40, {
    letterSpacing: em(36, theme.letterSpacing.bigNumber),
    color: ink900,
    ...tabular,
  }),
  /** Tiêu đề thẻ / giá trị lớn của dòng: 18/24 · 700. */
  cardTitle: role(fonts.bold, 18, 24, { color: ink900 }),
  /** Dòng chính (tên khách, tên mục): 16/22 · 600. */
  rowPrimary: role(fonts.semibold, 16, 22, { color: ink900 }),
  /** Nội dung: 15/22 · 400. */
  body: role(fonts.regular, 15, 22, { color: ink900 }),
  /** Chữ phụ: 14/20 · 500 · muted. */
  secondary: role(fonts.medium, 14, 20, { color: muted }),
  /** Chú thích: 13/18 · 500 · muted — nhỏ nhất được phép (trừ nhãn tab). */
  caption: role(fonts.medium, 13, 18, { color: muted }),
  /** Nhãn nhóm: 12/16 · 700 · 0.06em · HOA · muted. */
  sectionLabel: role(fonts.bold, 12, 16, {
    letterSpacing: em(12, theme.letterSpacing.sectionLabel),
    textTransform: 'uppercase',
    color: muted,
  }),
  /** Nút lớn (CTA chính): 16 · 700. */
  buttonLg: role(fonts.bold, 16, 22),
  /** Nút vừa / nhỏ: 15 · 600. */
  buttonMd: role(fonts.semibold, 15, 20),
  /** Chip / lựa chọn / hành động chữ ở thanh trên: 14 · 600. */
  chip: role(fonts.semibold, 14, 20),
  /** Nhãn tab bar: 11 · 600. */
  tabLabel: role(fonts.semibold, 12, 16),
  /** Bổ sung (không phải cỡ chữ): số tiền/giờ luôn tabular. Dùng kèm vai trò: `[text.rowPrimary, text.numeric]`. */
  numeric: { ...fonts.semibold, ...tabular },
} satisfies Record<string, TextStyle>;

/**
 * Preset chữ theo ADR-019/023 + thang chữ (docs/19 §4). Dùng: `<Text style={text.rowPrimary}>`;
 * thêm `color` ở nơi dùng nếu cần khác mặc định. Tên cũ giữ làm alias để code cũ vẫn chạy
 * (display→titleTab, displayLong→titlePushed, bigNumber→keyNumber, bodyMuted→secondary).
 */
export const text = {
  ...roles,
  display: roles.titleTab,
  displayLong: roles.titlePushed,
  bigNumber: roles.keyNumber,
  bodyMuted: roles.secondary,
} satisfies Record<string, TextStyle>;

/** Kiểu bề mặt dựng sẵn (nền + viền + bóng). Giảm độ trong suốt → dùng `surface.cardSolid`. */
export const surface = {
  card: {
    backgroundColor: theme.color.card.bg,
    borderWidth: 1,
    borderColor: theme.color.card.border,
    borderRadius: theme.radius.card,
    ...shadows.card,
  },
  cardSolid: {
    backgroundColor: theme.color.card.solid,
    borderWidth: 1,
    borderColor: theme.color.card.solid,
    borderRadius: theme.radius.card,
    ...shadows.cardOpaque,
  },
  /** Thẻ tiền E1 (khách báo đã chuyển). */
  claimedCard: {
    backgroundColor: theme.color.claimedCard.bg,
    borderWidth: 1,
    borderColor: theme.color.claimedCard.border,
    borderRadius: theme.radius.card,
    ...shadows.card,
  },
} satisfies Record<string, ViewStyle>;
