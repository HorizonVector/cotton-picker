import { defineConfig } from 'vite';

// base './' → la cartella dist/ funziona anche servita da una sottocartella.
export default defineConfig({
  base: './',
  server: { port: 5173, open: true },
  build: { chunkSizeWarningLimit: 1000 },
});
