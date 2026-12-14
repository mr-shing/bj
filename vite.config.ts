import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

export default defineConfig({
  plugins: [react()],
  // The request form posts to server.js; forward it while developing.
  server: {proxy: {'/api': 'http://127.0.0.1:3001'}},
  // The same path is used in preview builds.
  preview: {proxy: {'/api': 'http://127.0.0.1:3001'}},
  build: {
    // OUT_DIR lets a test build go somewhere other than dist/, which production serves.
    outDir: process.env.OUT_DIR || 'dist',
    // The admin panel is a second page, built to dist/login-panel.html.
    // The SSR build (vite build --ssr) takes its own entry, so skip this there.
    rollupOptions: process.argv.includes('--ssr')
      ? {}
      : {input: {main: 'index.html', panel: 'login-panel.html'}},
    emptyOutDir: true,
    // three.js (~500 kB raw) only loads through the lazy import in App.tsx.
    chunkSizeWarningLimit: 700,
  },
});
