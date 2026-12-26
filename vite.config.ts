import fs from 'node:fs';
import path from 'node:path';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { validateDialogueFile, type DialogueFile } from './src/story/dialogueValidator';

/**
 * Validates `src/data/dialogue.json` at dev start and production build time.
 * Fails the build immediately on missing IDs, unreachable nodes, or unknown flags.
 */
function validateDialoguePlugin(): Plugin {
  const file = resolve(import.meta.dirname, 'src/data/dialogue.json');
  const check = (): void => {
    if (!fs.existsSync(file)) return;
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw) as DialogueFile;
    const result = validateDialogueFile(parsed);
    if (!result.valid) {
      throw new Error(`Dialogue validation failed:\n${result.errors.map((e) => `  - ${e}`).join('\n')}`);
    }
  };
  return {
    name: 'validate-dialogue-json',
    buildStart() {
      check();
    },
    handleHotUpdate(ctx) {
      if (path.resolve(ctx.file) === path.resolve(file)) {
        check();
      }
    },
  };
}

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
  plugins: [serveReferenceImagesPlugin(), validateDialoguePlugin()],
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
