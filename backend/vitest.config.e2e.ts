import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Haqiqiy bazaga ulanadigan testlar: bir nechta fayl parallel ishlaganda sekinroq
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
