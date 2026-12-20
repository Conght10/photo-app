import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Next dùng JSX tự động; esbuild của vitest cần biết để test được page/component .tsx.
  esbuild: { jsx: 'automatic' },
  test: { pool: 'threads', poolOptions: { threads: { singleThread: true } } },
});
