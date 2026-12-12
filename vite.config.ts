import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' keeps the build portable from a repo subpath on GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5174 },
  build: { outDir: 'dist', target: 'es2022' },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
});
