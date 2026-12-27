import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  // Inlined images would be fine, but inlined scripts would break the page's security rules
  build: { assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  server: { port: 5180, proxy: { '/api': 'http://localhost:3000' } },
});
