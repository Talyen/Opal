/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    strictPort: true
  },
  test: {
    // Browser specs in e2e/ run under Playwright, not Vitest.
    include: ['src/**/*.test.ts']
  }
});
