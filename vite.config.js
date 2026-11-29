import { defineConfig } from 'vite';
import { resolve } from 'path';

// Relative base path keeps the built bundle drop-in ready for Electron (file://) packaging.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        lab: resolve(__dirname, 'lab.html'),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
