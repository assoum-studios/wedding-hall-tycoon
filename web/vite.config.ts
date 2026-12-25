import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
// VERSION at the repo root is the one source of the version name (studio template).
const version = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000, target: 'es2020' },
  server: { host: true, port: 5173 },
});
