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
 * Tên font đã nạp trong app/_layout.tsx (useFonts). Trên Android `fontWeight` không chọn được file font
 * tuỳ chỉnh, nên mỗi độ đậm là một fontFamily riêng — luôn dùng các preset này thay vì fontWeight.
 */
export const fontFiles = {
  regular: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semibold: 'BeVietnamPro_600SemiBold',
  bold: 'BeVietnamPro_700Bold',
  display: 'NotoSerif_600SemiBold',
} as const;

export const fonts = {
  regular: { fontFamily: fontFiles.regular },
  medium: { fontFamily: fontFiles.medium },
  semibold: { fontFamily: fontFiles.semibold },
  bold: { fontFamily: fontFiles.bold },
  display: { fontFamily: fontFiles.display },
} satisfies Record<string, TextStyle>;

/** Khoảng chừa dưới nội dung các màn trong tab để tab bar kính nổi không che nội dung. */
export const TAB_BAR_CLEARANCE = 120;
