import { theme } from '@shotbook/shared';
import type { TextStyle } from 'react-native';

export const color = {
  ...theme.color,
  white: '#FFFFFF',
  /** Nền chip/banner nhạt — trộn sẵn để không phụ thuộc opacity. */
  warningBg: '#FFF3DC',
  warningFg: '#7A4E00',
  dangerBg: '#FDECEC',
  dangerFg: '#A32F2F',
  successBg: '#E4F5EB',
  successFg: '#136838',
  infoBg: '#ECF1FD',
} as const;

export const { spacing, fontSize, radius, minTouch } = theme;

/**
 * Một họ font cho cả app: Plus Jakarta Sans (ADR-017). Tên font đã nạp trong app/_layout.tsx (useFonts).
 * Trên Android `fontWeight` không chọn được file font tuỳ chỉnh, nên mỗi độ đậm là một fontFamily
 * riêng — luôn dùng các preset này thay vì fontWeight.
 */
export const fontFiles = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const fonts = {
  regular: { fontFamily: fontFiles.regular },
  medium: { fontFamily: fontFiles.medium },
  semibold: { fontFamily: fontFiles.semibold },
  bold: { fontFamily: fontFiles.bold },
  /** Tiêu đề màn hình & số liệu chính: đậm hơn, chữ khít lại một chút. */
  display: { fontFamily: fontFiles.extrabold, letterSpacing: -0.4 },
} satisfies Record<string, TextStyle>;

/** Khoảng chừa dưới nội dung các màn trong tab để tab bar kính nổi không che nội dung. */
export const TAB_BAR_CLEARANCE = 120;
