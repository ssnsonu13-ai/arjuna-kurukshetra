import { defineConfig } from 'vitest/config';

// Relative base so the same build runs from GitHub Pages (/<repo>/), a custom
// domain, or any static file server without rebuilding.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
  server: { host: true },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
