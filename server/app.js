import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify from 'fastify';
import { adminRoutes } from './admin/routes.js';
import { contentRoutes } from './content/routes.js';
import { createContentService } from './content/service.js';
import { leadRoutes } from './leads/routes.js';
import { handleError, handleNotFound } from './lib/errors.js';
import { registerSite } from './static.js';

const contentSecurityPolicy = {
  directives: {
    defaultSrc: ["'self'"],
    // The Draco decoder of the 3D models is WebAssembly and runs in a blob worker.
    scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
    workerSrc: ["'self'", 'blob:'],
    connectSrc: ["'self'", 'blob:', 'data:'],
    imgSrc: ["'self'", 'blob:', 'data:'],
    styleSrc: ["'self'", "'unsafe-inline'"],
    fontSrc: ["'self'", 'data:'],
    frameAncestors: ["'none'"],
    // HTTPS is enforced by the host; this would break the site on plain local addresses.
    upgradeInsecureRequests: null,
  },
};

export async function buildApp({
  db,
  content = null,
  bot = null,
  trustProxy = '',
  siteUrl = null,
  logLevel = 'info',
  serveSite = false,
}) {
  content ??= await createContentService(db);
  const app = Fastify({
    logger: { level: logLevel },
    trustProxy: trustProxy || false,
    bodyLimit: 16 * 1024,
  });

  app.setErrorHandler(handleError);
  // JSON only: other sites cannot send it without permission from the browser.
  app.removeContentTypeParser('text/plain');

  await app.register(helmet, { contentSecurityPolicy });
  await app.register(rateLimit, { global: false });
  await app.register(cookie);

  app.get('/api/health', async () => {
    await db.execute(sql`select 1`);
    return { data: { status: 'ok' } };
  });
  await app.register(leadRoutes, { prefix: '/api/v1', db, bot });
  await app.register(contentRoutes, { prefix: '/api/v1', content });
  await app.register(adminRoutes, { prefix: '/api/v1/admin', db, content });
  const hasSite = serveSite && (await registerSite(app, { content, siteUrl }));
  if (!hasSite) app.setNotFoundHandler(handleNotFound);

  return app;
}
