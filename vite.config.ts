import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// base './' lets the build run from any folder, including GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: true },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    // The rules. The browser tests cover the screens.
    coverage: {
      provider: 'v8',
      include: ['src/domain.ts'],
      reporter: ['text'],
      thresholds: { lines: 90, branches: 85 },
    },
  },
});
