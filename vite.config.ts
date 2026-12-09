import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // GitHub Pages liefert die Seite unter /AceOfSpades/ aus.
  base: process.env.GITHUB_PAGES ? '/AceOfSpades/' : '/',
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 900 },
  resolve: {
    alias: {
      '@engine': fileURLToPath(new URL('./supabase/functions/_shared/engine/index.ts', import.meta.url)),
      '@blackjack': fileURLToPath(new URL('./supabase/functions/_shared/blackjack/index.ts', import.meta.url)),
      '@poker': fileURLToPath(new URL('./supabase/functions/_shared/poker/index.ts', import.meta.url)),
      '@quizpoker': fileURLToPath(new URL('./supabase/functions/_shared/quizpoker/index.ts', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
