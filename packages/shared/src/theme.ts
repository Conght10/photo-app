/**
 * Design tokens dùng chung cho web (Tailwind) và mobile (StyleSheet). Xem docs/05-ux-flows.md §2, ADR-016 và ADR-019.
 * Phong cách "Giờ vàng → Giờ xanh" (ADR-019): nền gradient nhạt trên mọi màn, thẻ trắng trong mờ bo lớn,
 * nút pill, một màu ink xanh-đêm duy nhất cho thương hiệu/CTA. Kính chỉ cho lớp nổi (tab bar, thanh CTA, sheet).
 */
/** Font hệ thống (ADR-020): SF Pro / Roboto / Segoe UI. */
export const systemStack =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const theme = {
  color: {
    /** Ink "giờ xanh": màu thương hiệu duy nhất — nút chính, eyebrow, liên kết, chip/ngày được chọn. */
    ink: '#2A3380',
    inkPressed: '#1F2766',
    /** Alias của ink — giữ khoá `primary` để code cũ vẫn chạy. */
    primary: '#2A3380',
    /** Liên kết và thao tác phụ dạng chữ (= ink). */
    link: '#2A3380',
    success: '#1E9E5A',
    warning: '#D98B00',
    danger: '#D64545',
    surface: '#FFFFFF',
    neutral: {
      50: '#F7F7F8',
      100: '#EFEFF1',
      200: '#E2E2E6',
      400: '#9A9AA3',
      /** Chữ phụ (muted). */
      600: '#565A6E',
      800: '#2A2A30',
      /** Chữ chính. */
      900: '#1B1D2E',
    },
    /** Đường kẻ mảnh, track thanh tiến độ. */
    divider: '#ECECF2',
    /** Viền ô nhập: mặc định trong suốt (ô nền `secondary`), focus = ink, lỗi = danger.fg. */
    border: { input: 'transparent', inputFocus: '#2A3380', inputError: '#A32F2F' },
    /** Nền nút phụ / chip chưa chọn. */
    secondary: '#EEEFF6',
    /** Nút/ngày bị vô hiệu ("Kín"). */
    disabledBg: '#F4F4F7',
    disabledFg: '#9A9DAE',
    /** Cặp nền/chữ của trạng thái; fg ≥ 4.5:1 trên bg và trên trắng. */
    status: {
      /** Chờ cọc. */
      warning: { bg: '#FBEBD0', fg: '#7A4A00' },
      /** Khách báo đã chuyển (E1) — chip. */
      claimed: { bg: '#FBE3BF', fg: '#7A4A00' },
      /** Đã cọc. */
      success: { bg: '#DFF1E6', fg: '#1C6B43' },
      /** Chờ duyệt. */
      pending: { bg: '#ECE6F7', fg: '#5B3D99' },
      /** Huỷ. */
      danger: { bg: '#FBE7E7', fg: '#A32F2F' },
      /** Hoàn thành. */
      neutral: { bg: '#ECECEF', fg: '#4A4C5A' },
    },
    /** Thẻ tiền E1 (khách báo đã chuyển): nền ấm + viền hổ phách. */
    claimedCard: { bg: 'rgba(255,248,238,0.94)', border: '#F0D2A6' },
    /** Thẻ nội dung: trắng trong mờ, KHÔNG blur (rẻ trên Android). Giảm độ trong suốt → solid (#FFFFFF). */
    card: {
      bg: 'rgba(255,255,255,0.86)',
      border: 'rgba(255,255,255,0.95)',
      solid: '#FFFFFF',
    },
    /** Lớp kính nổi (tab bar, thanh CTA dưới, sheet). Chữ trên kính luôn dùng neutral.900. */
    glass: {
      tint: 'rgba(255,255,255,0.78)',
      /** Android/không có blur: gần đặc để vẫn đạt tương phản. */
      tintStrong: 'rgba(255,255,255,0.92)',
      border: 'rgba(255,255,255,0.9)',
      edge: 'rgba(27,29,46,0.08)',
    },
    /**
     * Gradient nền app thợ dạng 3 điểm dừng (tương thích code cũ: expo-linear-gradient `colors`).
     * Bản đầy đủ có blob nằm ở `theme.backdrop.app`.
     */
    backdrop: ['#DFE2F5', '#F1E6EE', '#F5F0EA'],
  },
  /** Nền theo ADR-019. `css` cho web; `base`/`blobs`/`linear3` cho expo-linear-gradient. Tĩnh, không animation. */
  backdrop: {
    app: {
      css: 'radial-gradient(130% 45% at 0% 0%, #D9DDF5 0%, transparent 70%), radial-gradient(90% 40% at 100% 40%, #F8DCC8 0%, transparent 70%), linear-gradient(180deg, #ECECF6 0%, #F5F0EA 100%)',
      /** Nền gốc dọc: trên → dưới. */
      base: ['#ECECF6', '#F5F0EA'],
      /** Hai vệt màu mềm vẽ chồng lên base (x/y/w/h theo % của màn hình; blob mờ dần về trong suốt). */
      blobs: [
        { color: '#D9DDF5', x: 0, y: 0, w: 1.3, h: 0.45 },
        { color: '#F8DCC8', x: 1, y: 0.4, w: 0.9, h: 0.4 },
      ],
      /** Phương án 3 điểm dừng nếu không vẽ blob. */
      linear3: ['#DFE2F5', '#F1E6EE', '#F5F0EA'],
    },
    customer: {
      /** Trang khách: ảnh của thợ trên nền đặc; vệt tím/đào chỉ đặt DƯỚI ảnh hero. */
      css: 'linear-gradient(180deg, #F6F4F0, #F5F0EA)',
      base: ['#F6F4F0', '#F5F0EA'],
      /** Vệt sáng đặt dưới hero (CSS, dùng thêm khi cần). */
      glowCss:
        'radial-gradient(90% 40% at 0% 0%, #D9DDF5 0%, transparent 70%), radial-gradient(80% 40% at 100% 30%, #F8DCC8 0%, transparent 70%)',
      blobs: [
        { color: '#D9DDF5', x: 0, y: 0, w: 0.9, h: 0.4 },
        { color: '#F8DCC8', x: 1, y: 0.3, w: 0.8, h: 0.4 },
      ],
    },
  },
  /** Bóng đổ (RN iOS: shadowOffset/Opacity/Radius; Android: elevation). `css` cho web. */
  shadow: {
    card: {
      color: 'rgba(30,30,70,0.05)',
      x: 0,
      y: 8,
      blur: 24,
      css: '0 8px 24px rgba(30,30,70,0.05)',
    },
    glass: {
      color: 'rgba(30,30,70,0.12)',
      x: 0,
      y: 10,
      blur: 30,
      css: '0 10px 30px rgba(30,30,70,0.12)',
    },
    /** Mức 2 — hộp xác nhận, sheet, toast (luôn có lớp mờ phía sau). */
    overlay: {
      color: 'rgba(30,30,70,0.18)',
      x: 0,
      y: 16,
      blur: 40,
      css: '0 16px 40px rgba(30,30,70,0.18)',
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
  /** Vòng focus bàn phím (web khách): ink 2px, cách 2px. Mobile chưa cần. */
  focusRing: { color: '#2A3380', width: 2, offset: 2, css: '2px solid #2A3380' },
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
} as const;

export type Theme = typeof theme;
