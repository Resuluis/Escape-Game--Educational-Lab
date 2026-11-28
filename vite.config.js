import { defineConfig } from 'vite';

// Relative base path keeps the built bundle drop-in ready for Electron (file://) packaging.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
