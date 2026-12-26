import fs from 'node:fs';
import path from 'node:path';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Dev-only middleware serving `reference_image/*.png` at `/__ref/<filename>`
 * so the standalone Asset Studio (`assets.html`) can show exact side-by-side
 * reference previews WITHOUT loading or bundling those images into `dist/`.
 */
function serveReferenceImagesPlugin(): Plugin {
  const refDir = resolve(import.meta.dirname, 'reference_image');
  return {
    name: 'serve-reference-images-dev-only',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__ref/', (req, res, next) => {
        const rawName = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
        const safeName = path.basename(rawName);
        if (!safeName.toLowerCase().endsWith('.png')) {
          next();
          return;
        }
        const fullPath = path.join(refDir, safeName);
        if (!fs.existsSync(fullPath)) {
          res.statusCode = 404;
          res.end('Reference image not found');
          return;
        }
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'no-cache');
        fs.createReadStream(fullPath).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [serveReferenceImagesPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 5500,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        assets: resolve(import.meta.dirname, 'assets.html'),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
