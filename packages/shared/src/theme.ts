/** Design tokens dùng chung cho web (Tailwind) và mobile (NativeWind). Xem docs/05-ux-flows.md §2. */
export const theme = {
  color: {
    primary: '#2F6FED',
    success: '#1E9E5A',
    warning: '#D98B00',
    danger: '#D64545',
    neutral: {
      50: '#F8F9FB',
      100: '#EEF0F4',
      200: '#DDE1E8',
      400: '#9AA3B2',
      600: '#5B6476',
      800: '#2B3140',
      900: '#151922',
    },
  },
  fontSize: { xs: 12, sm: 14, base: 16, lg: 20, xl: 24, '2xl': 32 },
  spacing: { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32 },
  radius: { card: 8, button: 12, pill: 999 },
  minTouch: 44,
} as const;

export type Theme = typeof theme;
