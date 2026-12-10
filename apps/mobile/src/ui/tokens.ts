import { theme } from '@shotbook/shared';

export const color = {
  ...theme.color,
  white: '#FFFFFF',
  /** Nền chip/banner nhạt — trộn sẵn để không phụ thuộc opacity. */
  warningBg: '#FFF6E5',
  dangerBg: '#FDECEC',
  successBg: '#E8F6EE',
  primaryBg: '#EAF1FE',
} as const;

export const { spacing, fontSize, radius, minTouch } = theme;
