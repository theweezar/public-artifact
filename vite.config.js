import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  // Relative asset paths, so the build works under /<repo-name>/ on GitHub Pages.
  base: './',
  plugins: [preact()],
  // StatiCrypt ships CommonJS modules; pre-bundle them for the dev server.
  optimizeDeps: { include: ['staticrypt/lib/codec.js', 'staticrypt/lib/cryptoEngine.js'] },
  build: {
    // Hash-only names: nothing about an article may show in a file name.
    rollupOptions: { output: { chunkFileNames: 'assets/[hash].js' } },
  },
});
