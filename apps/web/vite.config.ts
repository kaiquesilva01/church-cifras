import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { preloadHints } from './build/preloadHints';
import { appVersionPlugin } from './build/appVersion';
import { createPwaOptions, cacheEmulatorStorage } from './build/pwaConfig';
import { messagingSwPlugin } from './build/messagingSw';
import { lazyChunks } from './build/lazyChunks';
import { landingPlugin } from './build/landing';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [
      react(),
      landingPlugin(),
      preloadHints(['bootstrap', 'firebase-core']),
      appVersionPlugin(process.env.VITE_APP_VERSION || 'dev'),
      VitePWA(
        createPwaOptions(cacheEmulatorStorage(mode, env), env.VITE_EMULATOR_HOST || 'localhost'),
      ),
      messagingSwPlugin(env),
      lazyChunks(['messaging']),
    ],
    build: {
      rolldownOptions: {
        // O app e a landing page são páginas separadas: a landing não carrega React nem Firebase.
        input: {
          index: resolve(import.meta.dirname, 'index.html'),
          conhecer: resolve(import.meta.dirname, 'conhecer/index.html'),
        },
        output: {
          // Stable chunk names: the heavy libraries get long-lived cache entries and show up by name.
          codeSplitting: {
            groups: [
              { name: 'pdfjs', test: /node_modules\/pdfjs-dist\// },
              {
                name: 'overlay',
                test: /node_modules\/(pdf-lib|@pdf-lib)\/|packages\/overlay\/src\/(measure|fontkit|overlayWriter|rewriteWriter)\./,
              },
              {
                // Auth + Firestore (the app shell); Storage and Functions stay lazy.
                name: 'firebase-core',
                test: /node_modules\/(firebase\/(app|auth|firestore)|@firebase\/(app|auth|firestore|util|component|logger|webchannel-wrapper))\//,
              },
              {
                // Só a aba Mais (avisos) usa; fora do app shell e do precache. Vem depois do firebase-core:
                // senão este grupo captura @firebase/app e util, que o app shell importa.
                name: 'messaging',
                test: /node_modules\/(firebase\/messaging|@firebase\/messaging)\//,
              },
            ],
          },
        },
      },
    },
    server: {
      host: true,
      port: 5173,
      watch: { usePolling: process.env.CHOKIDAR_USEPOLLING === 'true' },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'build/**/*.test.ts', 'scripts/**/*.test.mjs'],
      // Run afterEach hooks in registration order so the RTL cleanup in setup.ts unmounts before a
      // file's afterEach unstubs globals (ResizeObserver...). The default 'stack' order unstubbed first,
      // and a pending passive effect (PdfPages) could flush in between and throw under load.
      sequence: { hooks: 'list' },
    },
  };
});
