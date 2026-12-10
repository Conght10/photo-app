import type { Config } from 'tailwindcss';
import { theme } from '@shotbook/shared';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { ...theme.color, neutral: theme.color.neutral },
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
