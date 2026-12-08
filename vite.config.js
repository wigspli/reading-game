// Builds the reading game into plain files in the dist folder.
// No server is needed: open the files from GitHub Pages (or any web host).
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: 'src/game',
  base: './',
  publicDir: false,
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  server: {
    fs: { allow: [root] },
  },
});
