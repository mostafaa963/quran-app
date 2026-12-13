import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' keeps the build portable from a repo subpath on GitHub Pages.
// The APK opens the site from files inside the app (file://), where browsers refuse
// ES modules. APK_BUILD=1 writes one classic script into dist-apk instead.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const apk = env['APK_BUILD'] === '1';

const appVersion = env['APP_VERSION'] ?? '2.2';
const appCode = env['APP_CODE'] ?? '0';

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_CODE__: JSON.stringify(appCode),
  },
  plugins: [
    react(),
    {
      name: 'classic-script-for-file-urls',
      apply: 'build',
      enforce: 'post',
      transformIndexHtml(html: string) {
        if (!apk) return html;
        return html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>').replace(/ crossorigin/g, '');
      },
    },
  ],
  server: { port: 5174 },
  build: apk
    ? {
        outDir: 'dist-apk',
        target: 'es2019',
        modulePreload: false,
        rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
      }
    : { outDir: 'dist', target: 'es2022' },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
});
