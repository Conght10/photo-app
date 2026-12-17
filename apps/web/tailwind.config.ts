import type { Config } from 'tailwindcss';
import { theme } from '../../packages/shared/src/theme';

// glass/backdrop là token cho lớp kính/nền (dùng trong globals.css), không phải màu Tailwind.
const { glass, backdrop, ...colors } = theme.color;
void glass;
void backdrop;

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Màu: ink/primary/link, neutral, divider, secondary, status.{warning,claimed,success,pending,danger,neutral}.{bg,fg},
      // card.{bg,border,solid}, claimedCard.{bg,border} → ví dụ `bg-status-warning-bg text-status-warning-fg`.
      // danger-fg giữ làm alias (= status.danger.fg).
      colors: { ...colors, 'danger-fg': theme.color.status.danger.fg },
      fontFamily: {
        // ADR-020: nội dung = font hệ thống; tiêu đề/eyebrow/số chính = Plus Jakarta Sans (--font-display).
        sans: [theme.font.body],
        display: ['var(--font-display)', theme.font.body],
      },
      fontSize: Object.fromEntries(
        Object.entries(theme.fontSize).map(([key, value]) => [key, `${value}px`]),
      ),
      letterSpacing: {
        eyebrow: `${theme.letterSpacing.eyebrow}em`,
        'section-label': `${theme.letterSpacing.sectionLabel}em`,
        display: `${theme.letterSpacing.display}em`,
      },
      spacing: Object.fromEntries(
        Object.entries(theme.spacing).map(([key, value]) => [key, `${value}px`]),
      ),
      borderRadius: {
        card: `${theme.radius.card}px`,
        inner: `${theme.radius.inner}px`,
        day: `${theme.radius.day}px`,
        button: `${theme.radius.button}px`,
        pill: `${theme.radius.pill}px`,
        glass: `${theme.radius.glass}px`,
        bar: `${theme.radius.bar}px`,
      },
      boxShadow: {
        card: theme.shadow.card.css,
        glass: theme.shadow.glass.css,
      },
      minHeight: { touch: `${theme.minTouch}px` },
    },
  },
  plugins: [],
};

export default config;
