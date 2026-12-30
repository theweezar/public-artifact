import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { PDF_MODES } from './src/lib/pdf.js';

const FONTS = ['inter', 'outfit'];

// Variables already set in the shell win over .env.
const envFile = fileURLToPath(new URL('.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const pdfMode = process.env.ARTIFACT_PDF_MODE || 'print';
if (!PDF_MODES.includes(pdfMode)) throw new Error(`ARTIFACT_PDF_MODE must be one of: ${PDF_MODES.join(', ')}`);

const font = process.env.ARTIFACT_FONT || 'inter';
if (!FONTS.includes(font)) throw new Error(`ARTIFACT_FONT must be one of: ${FONTS.join(', ')}`);

export default defineConfig({
  // Relative asset paths, so the build works under /<repo-name>/ on GitHub Pages.
  base: './',
  plugins: [preact()],
  // Only the chosen font is bundled.
  resolve: { alias: [{ find: /^@app-fonts/, replacement: fileURLToPath(new URL(`src/fonts/${font}.css`, import.meta.url)) }] },
  // Only this value reaches the app. The other .env values are secrets and must stay out of the build.
  define: { __PDF_MODE__: JSON.stringify(pdfMode) },
  // StatiCrypt ships CommonJS modules; pre-bundle them for the dev server.
  optimizeDeps: { include: ['staticrypt/lib/codec.js', 'staticrypt/lib/cryptoEngine.js'] },
  build: {
    // Hash-only names: nothing about an article may show in a file name.
    rollupOptions: { output: { chunkFileNames: 'assets/[hash].js' } },
  },
});
