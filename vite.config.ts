import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'path';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.config.ts';

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    sourcemap: true,
    copyPublicDir: false,
    emptyOutDir: true,
    modulePreload: {
      polyfill: false,
    },
    manifest: false,
    rollupOptions: {},
  },
});
