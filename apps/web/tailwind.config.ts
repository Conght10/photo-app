import type { Config } from 'tailwindcss';
import { theme } from '@shotbook/shared';

// glass/backdrop là token cho lớp kính (dùng trong globals.css), không phải màu Tailwind.
const { glass, backdrop, ...colors } = theme.color;
void glass;
void backdrop;

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // danger-fg: chữ lỗi trên nền trắng đạt ≥ 4.5:1 (danger gốc chỉ ~4.4:1) — khớp dangerFg ở mobile.
      colors: { ...colors, 'danger-fg': '#A32F2F' },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        // Tiêu đề dùng cùng họ font, đậm hơn (globals.css .font-display) — ADR-017.
        display: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      fontSize: Object.fromEntries(
        Object.entries(theme.fontSize).map(([key, value]) => [key, `${value}px`]),
      ),
      spacing: Object.fromEntries(
        Object.entries(theme.spacing).map(([key, value]) => [key, `${value}px`]),
      ),
      borderRadius: {
        card: `${theme.radius.card}px`,
        button: `${theme.radius.button}px`,
        pill: `${theme.radius.pill}px`,
      },
      minHeight: { touch: `${theme.minTouch}px` },
    },
  },
  plugins: [],
};

export default config;
