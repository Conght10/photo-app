/**
 * Design tokens dùng chung cho web (Tailwind) và mobile (StyleSheet). Nguồn chuẩn: docs/20-design-system.md §1.
 * Phong cách ADR-019 (thẻ mờ bo lớn, nút pill, kính chỉ cho lớp nổi) + nền kem chung (ADR-022)
 * + màu chủ đạo "Rêu khói" (ADR-023): `ink` rêu đậm cho NỀN đặc, `accent` rêu cho NÉT (chữ/icon/viền).
 * Không màu trạng thái nào là xanh lá ("Đã xác nhận" = xanh lam xám).
 */
/** Font hệ thống (ADR-020): SF Pro / Roboto / Segoe UI. */
export const systemStack =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Nền kem dọc, tĩnh (ADR-022, giá trị ADR-023). `css` cho web; `base` cho expo-linear-gradient. */
const cream = {
  css: 'linear-gradient(180deg, #F3EFE7 0%, #F1ECE3 100%)',
  base: ['#F3EFE7', '#F1ECE3'],
  /** Màu đặc khớp đầu nền: tấm nội dung đè ảnh bìa, nền màn trước khi vẽ gradient. */
  solid: '#F3EFE7',
} as const;

export const theme = {
  color: {
    /** Rêu đậm — màu NỀN đặc của thương hiệu: nút chính, nút +, chip/ngày đang chọn, công tắc bật, toast. */
    ink: '#1F2E26',
    inkPressed: '#15201A',
    /** Alias của ink — giữ khoá `primary` để code cũ vẫn chạy. */
    primary: '#1F2E26',
    /** Rêu — màu NÉT của thương hiệu: eyebrow, liên kết, nút chữ, icon nội dung, tab đang chọn, viền chọn, focus. */
    accent: '#2F4A3A',
    /** Liên kết và thao tác phụ dạng chữ (= accent). */
    link: '#2F4A3A',
    /** Màu thô chỉ cho icon/đường nét lớn (không cho chữ). success = xanh lam xám (ADR-023). */
    success: '#3D6A99',
    warning: '#D98B00',
    danger: '#D64545',
    surface: '#FBF9F5',
    neutral: {
      50: '#F7F5F0',
      100: '#EFECE5',
      200: '#E2DDD2',
      400: '#9B988F',
      /** Chữ phụ (muted). */
      600: '#5B6058',
      800: '#2C302D',
      /** Chữ chính. */
      900: '#1F2421',
    },
    /** Đường kẻ mảnh, track thanh tiến độ. */
    divider: '#E2DDD2',
    /** Viền ô nhập: mặc định trong suốt (ô nền `secondary`), focus = accent, lỗi = danger.fg. */
    border: { input: 'transparent', inputFocus: '#2F4A3A', inputError: '#A32F2F' },
    /** Xám lá: nút phụ, chip chưa chọn, ô nhập, ô ngày chưa chọn, banner thông tin. */
    secondary: '#DDE3D6',
    /** Nút/ngày bị vô hiệu ("Kín"). */
    disabledBg: '#ECE8E0',
    disabledFg: '#9B988F',
    /** Nền ô ảnh khi chưa tải xong / ảnh lỗi. */
    photoPlaceholder: '#DDD6CA',
    /** Viền đứt: thẻ "Khách sẽ thấy" (LivePreview), khối giờ trống (AgendaFreeSlot). */
    dashedBorder: '#C8C1B4',
    /** Cặp nền/chữ của trạng thái; fg ≥ 4.5:1 trên bg và trên trắng. Không cặp nào là xanh lá (ADR-023). */
    status: {
      /** Chờ cọc. */
      warning: { bg: '#FBEBD0', fg: '#7A4A00' },
      /** Khách báo đã chuyển (E1) — chip. */
      claimed: { bg: '#FBE3BF', fg: '#7A4A00' },
      /** Đã xác nhận; thành công (xanh lam xám). */
      success: { bg: '#E3EAF2', fg: '#2F4F73' },
      /** Chờ duyệt. */
      pending: { bg: '#ECE6F7', fg: '#5B3D99' },
      /** Huỷ. */
      danger: { bg: '#FBE7E7', fg: '#A32F2F' },
      /** Hoàn thành, hết hạn. */
      neutral: { bg: '#ECE8E0', fg: '#4C4A44' },
    },
    /** Thẻ tiền E1 (khách báo đã chuyển): nền ấm + viền hổ phách. */
    claimedCard: { bg: 'rgba(255,248,238,0.94)', border: '#F0D2A6' },
    /** Thẻ nội dung: kem trắng trong mờ, KHÔNG blur (rẻ trên Android). Giảm độ trong suốt / QR → solid (#FFFFFF). */
    card: {
      bg: 'rgba(251,249,245,0.92)',
      border: '#E9E4DA',
      solid: '#FFFFFF',
    },
    /** Lớp kính nổi (tab bar, thanh CTA dưới, sheet, nút tròn trên ảnh). Chữ trên kính luôn dùng neutral.900. */
    glass: {
      tint: 'rgba(251,249,245,0.78)',
      /** Android/không có blur: gần đặc để vẫn đạt tương phản. */
      tintStrong: 'rgba(251,249,245,0.92)',
      border: 'rgba(255,255,255,0.9)',
      edge: 'rgba(31,46,38,0.08)',
    },
    /** Nền kem dạng 3 điểm dừng (tương thích code cũ: expo-linear-gradient `colors`). */
    backdrop: ['#F3EFE7', '#F2EEE5', '#F1ECE3'],
  },
  /** Nền kem chung cho mọi màn hai chế độ và web (ADR-022/023). `app`/`customer` là alias cũ của `cream`. */
  backdrop: {
    cream,
    app: cream,
    customer: cream,
  },
  /** Bóng đổ (RN iOS: shadowOffset/Opacity/Radius; Android: elevation). `css` cho web. */
  shadow: {
    card: {
      color: 'rgba(31,46,38,0.05)',
      x: 0,
      y: 8,
      blur: 24,
      css: '0 8px 24px rgba(31,46,38,0.05)',
    },
    glass: {
      color: 'rgba(31,46,38,0.12)',
      x: 0,
      y: 10,
      blur: 30,
      css: '0 10px 30px rgba(31,46,38,0.12)',
    },
    /** Mức 2 — hộp xác nhận, sheet, toast (luôn có lớp mờ phía sau). */
    overlay: {
      color: 'rgba(31,46,38,0.18)',
      x: 0,
      y: 16,
      blur: 40,
      css: '0 16px 40px rgba(31,46,38,0.18)',
    },
  },
  /**
   * Chuyển động: 150–250ms, ease-out. Khi người dùng bật "Giảm chuyển động" (reduce motion) thì bỏ scale/slide/fade dài,
   * chỉ giữ đổi màu tức thì (mobile: `AccessibilityInfo.isReduceMotionEnabled`; web: `prefers-reduced-motion`).
   */
  motion: {
    fast: 150,
    base: 200,
    slow: 250,
    /** CSS easing (ease-out). Mobile dùng `Easing.out(Easing.cubic)`. */
    easing: 'cubic-bezier(0.2, 0, 0, 1)',
  },
  /** Vòng focus bàn phím (web khách): accent 2px, cách 2px. Mobile chưa cần. */
  focusRing: { color: '#2F4A3A', width: 2, offset: 2, css: '2px solid #2F4A3A' },
  /** ADR-020: display = Plus Jakarta Sans (tiêu đề, eyebrow, số chính); body = font hệ thống. */
  font: { body: systemStack, display: 'Plus Jakarta Sans' },
  fontSize: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 20,
    xl: 24,
    '2xl': 32,
    display: 44,
    /** Tiêu đề màn hình 34/40; dài thì 30/36. */
    title: 34,
    titleLong: 30,
    /** Số lớn (giờ chụp kế tiếp, tiền cọc). */
    bigNumber: 40,
  },
  lineHeight: { title: 40, titleLong: 36, bigNumber: 44, body: 22, small: 20, eyebrow: 16 },
  /** Letter-spacing theo em (web dùng thẳng; mobile nhân với fontSize). */
  letterSpacing: { eyebrow: 0.08, sectionLabel: 0.06, display: -0.02, bigNumber: -0.02 },
  fontWeight: { regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800 },
  spacing: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 },
  /** card 24 · inner (khối trong thẻ) 16 · day 18 · pill 999 · glass 28 · bar 32 (thanh nổi 2 hàng). `button` giữ cho code cũ. */
  radius: { card: 24, inner: 16, day: 18, button: 999, pill: 999, glass: 28, bar: 32 },
  /** Lề ngang màn hình 24; khoảng giữa nhóm 20; giữa thẻ 12. */
  layout: { screenPaddingX: 24, groupGap: 20, cardGap: 12, cardPadding: 16 },
  minTouch: 44,
  /** Kích thước điều khiển nhỏ hơn vùng chạm (vùng chạm vẫn ≥ 44 nhờ hitSlop): chiều cao SegmentedControl. */
  size: { segment: 36 },
} as const;

export type Theme = typeof theme;
