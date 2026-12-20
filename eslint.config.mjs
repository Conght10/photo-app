import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.open-next/**',
      '**/.wrangler/**',
      '**/.expo/**',
      '**/coverage/**',
      '.claude/worktrees/**',
      'supabase/**',
      'packages/shared/src/db.types.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      'no-console': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': 'allow-with-description' }],
    },
  },
  {
    // Bộ giao diện (docs/20 §5.3): màn hình chỉ dùng token/preset, không tự đặt màu hex/rgb, cỡ chữ hay họ chữ bằng literal.
    // Cho phép spread `...text.*` và `fontSize: fontSize.base` (không phải literal). Ngoại lệ chỉ ở src/ui/** (nơi định nghĩa token).
    // 'warn' vì còn màn chưa dọn (Đợt 1–3); đổi thành 'error' khi hết cảnh báo.
    files: ['apps/mobile/src/features/**/*.{ts,tsx}', 'apps/mobile/app/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'warn',
        {
          selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
          message: 'Không dùng mã hex trực tiếp: dùng token màu (color.*) từ @/ui/tokens.',
        },
        {
          selector: 'Literal[value=/^rgba?\\(/]',
          message: 'Không dùng rgb()/rgba() trực tiếp: dùng token màu (color.*) từ @/ui/tokens.',
        },
        {
          selector: "Property[key.name='fontSize'][value.type='Literal']",
          message:
            'Không đặt fontSize bằng số: spread một preset text.* (vd. ...text.body) từ @/ui/tokens.',
        },
        {
          selector: "Property[key.name='fontFamily'][value.type='Literal']",
          message: 'Không đặt fontFamily bằng chuỗi: dùng preset text.* / fonts.* (ADR-020).',
        },
      ],
    },
  },
  {
    // File cấu hình CommonJS của Expo/Metro/Babel/Jest
    files: ['apps/mobile/*.config.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        module: 'writable',
        require: 'readonly',
        __dirname: 'readonly',
        process: 'readonly',
      },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Script dòng lệnh chạy bằng Node (scripts/**): in tiến trình ra console là việc chính của chúng.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', fetch: 'readonly', Buffer: 'readonly', URL: 'readonly' },
    },
    rules: { 'no-console': 'off' },
  },
);
