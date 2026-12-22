import { readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import compress from '@fastify/compress';
import serveStatic from '@fastify/static';
import { insertSavedContent } from '../shared/content/insert.js';
import { SERVICE_PAGES } from '../shared/content/service-pages.js';
import { renderPage } from '../shared/page/render.js';
import { renderServicePage } from '../shared/page/service.js';
import { servePage } from './content/page.js';
import { registerSearchFiles } from './content/search.js';
import { handleNotFound } from './lib/errors.js';

const root = fileURLToPath(new URL('../dist', import.meta.url));

function cacheControl(path) {
  // Files in bundle/ have a hash in their name; they never change.
  if (path.includes(`${sep}bundle${sep}`)) return 'public, max-age=31536000, immutable';
  if (path.includes(`${sep}assets${sep}`)) return 'public, max-age=86400';
  return 'no-cache';
}

/** The built pages, or null without a complete build. */
async function readPages() {
  try {
    return await Promise.all(
      ['index.html', 'admin.html', '404.html', 'service.html'].map((file) =>
        readFile(join(root, file), 'utf8'),
      ),
    );
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Serves the built site, so the page and the API share one address. False when it is not built. */
export async function registerSite(app, { content, getPageData, siteUrl }) {
  const pages = await readPages();
  if (!pages) {
    app.log.warn('dist/ is missing or incomplete: only the API is served. Run "npm run build".');
    return false;
  }
  const [home, admin, notFound, service] = pages;
  await app.register(compress);
  await app.register(serveStatic, {
    root,
    cacheControl: false,
    setHeaders: (reply, path) => reply.header('cache-control', cacheControl(path)),
  });
  servePage(app, '/', getPageData, (saved) => renderPage(home, saved, siteUrl));
  servePage(app, '/admin', getPageData, (saved) => insertSavedContent(admin, saved));
  // One page per service, so a search for a wardrobe finds a page about wardrobes.
  SERVICE_PAGES.forEach(({ slug }, i) =>
    servePage(app, `/${slug}`, getPageData, (saved) =>
      renderServicePage(service, saved, siteUrl, i),
    ),
  );
  app.get('/service.html', (request, reply) => reply.redirect(`/${SERVICE_PAGES[0].slug}`, 301));
  // One address per page, so search engines do not see copies.
  app.get('/index.html', (request, reply) => reply.redirect('/', 301));
  app.get('/admin.html', (request, reply) => reply.redirect('/admin', 301));
  registerSearchFiles(app, { content, siteUrl });

  app.setNotFoundHandler((request, reply) => {
    const wantsPage = request.method === 'GET' && request.headers.accept?.includes('text/html');
    if (!wantsPage || request.url.startsWith('/api/')) return handleNotFound(request, reply);
    return reply.code(404).type('text/html; charset=utf-8').send(notFound);
  });
  return true;
}
