import { defineConfig } from 'vite';

export default defineConfig({
  base: '/keeper-archipelago/',
  build: { outDir: 'dist' },
  server: { port: 5173, host: true },
});
