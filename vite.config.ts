import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Редактор контента в режиме разработки: `npm run dev` → http://localhost:5173/#/editor
 * Сохраняет изменения прямо в src/content/*.json. В сборку для GitHub Pages не попадает.
 */
function contentEditor(): Plugin {
  const allowed = new Set(['stars', 'garden', 'museum', 'tree', 'letters', 'special']);
  return {
    name: 'content-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__content/', (req, res) => {
        const name = (req.url ?? '').replace(/^\//, '').replace(/\?.*$/, '');
        if (!allowed.has(name)) {
          res.statusCode = 404;
          return res.end('unknown file');
        }
        const file = resolve(__dirname, 'src/content', `${name}.json`);
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.end(readFileSync(file, 'utf8'));
        }
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (c) => (body += c));
          req.on('end', () => {
            try {
              const data = JSON.parse(body);
              writeFileSync(file, JSON.stringify(data, null, 1) + '\n', 'utf8');
              res.end('ok');
            } catch (e) {
              res.statusCode = 400;
              res.end(String(e));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end();
      });
    },
  };
}

// base: './' — относительные пути, чтобы сайт работал на GitHub Pages
// по адресу https://<user>.github.io/<repo>/ без дополнительной настройки.
export default defineConfig({
  base: './',
  plugins: [react(), contentEditor()],
  build: {
    target: 'es2019',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          r3f: ['@react-three/fiber'],
          motion: ['framer-motion', 'gsap'],
        },
      },
    },
  },
  server: { host: true },
});
