/**
 * Design tokens dùng chung cho web (Tailwind) và mobile (StyleSheet). Xem docs/05-ux-flows.md §2 và ADR-016.
 * Phong cách: nội dung nền trắng đặc (content-first) + kính chỉ cho lớp điều hướng nổi.
 */
export const theme = {
  color: {
    /** Nút chính, nút +, chữ nhấn — gần đen để không tranh màu với ảnh của thợ. */
    primary: '#141414',
    /** Liên kết và thao tác phụ dạng chữ. */
    link: '#2459D6',
    success: '#1E9E5A',
    warning: '#D98B00',
    danger: '#D64545',
    surface: '#FFFFFF',
    neutral: {
      50: '#F7F7F8',
      100: '#EFEFF1',
      200: '#E2E2E6',
      400: '#9A9AA3',
      600: '#5E5E68',
      800: '#2A2A30',
      900: '#141414',
    },
    /** Lớp kính (tab bar, nút +, header, sheet). Chữ trên kính luôn dùng neutral.900. */
    glass: {
      tint: 'rgba(255,255,255,0.72)',
      /** Android/không có blur: gần đặc để vẫn đạt tương phản. */
      tintStrong: 'rgba(255,255,255,0.9)',
      border: 'rgba(255,255,255,0.7)',
      edge: 'rgba(20,20,20,0.08)',
    },
    /** Gradient nền rất nhạt cho màn tổng quan — không đặt chữ trực tiếp lên vùng không có thẻ. */
    backdrop: ['#FBEFF4', '#F1EFFB', '#EAF3FA'],
  },
  font: {
    /** Hỗ trợ đầy đủ dấu tiếng Việt. */
    body: 'Be Vietnam Pro',
    display: 'Noto Serif',
  },
  fontSize: { xs: 12, sm: 14, base: 16, lg: 20, xl: 24, '2xl': 32, display: 44 },
  spacing: { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32 },
  radius: { card: 12, button: 12, pill: 999, glass: 28 },
  minTouch: 44,
} as const;

export type Theme = typeof theme;
