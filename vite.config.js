import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import { insertSavedContent } from './shared/content/insert.js';
import { SERVICE_PAGES } from './shared/content/service-pages.js';
import { renderPage } from './shared/page/render.js';
import { renderServicePage } from './shared/page/service.js';

const fromRoot = (file) => resolve(import.meta.dirname, file);

/** In development the page comes from Vite, so it gets the saved content here instead of in server/. */
const slugs = SERVICE_PAGES.map(({ slug }) => slug);
const serviceIndex = (url = '') => slugs.indexOf(url.split(/[?#]/)[0].slice(1));

const savedContent = (apiUrl) => ({
  name: 'saved-content',
  apply: 'serve',
  // A service page such as /wardrobe is service.html with the content of that service.
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (serviceIndex(request.url) >= 0) request.url = '/service.html';
      next();
    });
  },
  async transformIndexHtml(html, { path, originalUrl }) {
    try {
      const response = await fetch(`${apiUrl}/api/v1/content`, {
        signal: AbortSignal.timeout(2000),
      });
      const { data } = await response.json();
      if (path.startsWith('/admin')) return insertSavedContent(html, data);
      if (path.startsWith('/service')) {
        return renderServicePage(html, data, null, Math.max(serviceIndex(originalUrl), 0));
      }
      return renderPage(html, data);
    } catch {
      return html; // Without the API the page shows its defaults.
    }
  },
});

export default defineConfig(({ mode }) => {
  const { PORT = '3000' } = loadEnv(mode, process.cwd(), 'PORT');
  const apiUrl = `http://127.0.0.1:${PORT}`;
  return {
    plugins: [savedContent(apiUrl)],
    // Relative URLs: the build runs from a domain root, a sub-folder or GitHub Pages without changes.
    base: './',
    input: {
      main: fromRoot('index.html'),
      admin: fromRoot('admin.html'),
      service: fromRoot('service.html'),
    },
    server: {
      // The local database changes all the time; the site does not depend on it.
      watch: { ignored: ['**/.data/**'] },
      // The server compares the Host header with the page's own address, so it must stay as it is.
      proxy: { '/api': { target: apiUrl, changeOrigin: false } },
    },
    // The kitchen's worker loads its decoder on its own.
    worker: { format: 'es' },
    build: {
      // `public/assets` is copied as is; hashed bundles go to their own folder.
      assetsDir: 'bundle',
      // three.js alone is larger than the default 500 kB limit.
      chunkSizeWarningLimit: 900,
    },
  };
});
