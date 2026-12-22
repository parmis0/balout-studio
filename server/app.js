import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify from 'fastify';
import { adminRoutes } from './admin/routes.js';
import { botWebhookRoutes } from './bot/routes.js';
import { createPageData } from './content/page.js';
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
    // The home page shows a service page in the cabinet that leads to it (src/sections/spaces.js).
    frameAncestors: ["'self'"],
    // HTTPS is enforced by the host; this would break the site on plain local addresses.
    upgradeInsecureRequests: null,
  },
};

export async function buildApp({
  db,
  content = null,
  bots = null,
  trustProxy = '',
  siteUrl = null,
  recoveryKey = null,
  logLevel = 'info',
  serveSite = false,
}) {
  content ??= await createContentService(db);
  const app = Fastify({
    logger: {
      level: logLevel,
      // Without what comes after "?": a search in the panel holds names and phone numbers. And without
      // the secret in the address a messenger calls.
      serializers: {
        req: ({ method, url, ip }) => ({
          method,
          url: url.split('?')[0].replace(/^(\/api\/v1\/bots\/[^/]*\/).+/, '$1…'),
          remoteAddress: ip,
        }),
      },
    },
    trustProxy: trustProxy || false,
    bodyLimit: 16 * 1024,
  });

  app.setErrorHandler(handleError);
  // JSON only: other sites cannot send it without permission from the browser.
  app.removeContentTypeParser('text/plain');

  await app.register(helmet, { contentSecurityPolicy });
  await app.register(rateLimit, { global: false });
  await app.register(cookie);

  if (bots) {
    app.addHook('onRequest', async () => bots.keepFresh());
    await app.register(botWebhookRoutes, { prefix: '/api/v1', bots });
  }

  // Limited, because each call keeps a database awake that sleeps when idle.
  const healthLimit = { max: 30, timeWindow: '1 minute' };
  app.get('/api/health', { config: { rateLimit: healthLimit } }, async () => {
    await db.execute(sql`select 1`);
    return { data: { status: 'ok' } };
  });
  await app.register(leadRoutes, { prefix: '/api/v1', db, bots });
  const getPageData = createPageData(content, bots);
  await app.register(contentRoutes, { prefix: '/api/v1', content, getPageData });
  await app.register(adminRoutes, { prefix: '/api/v1/admin', db, content, bots, recoveryKey });
  const hasSite = serveSite && (await registerSite(app, { content, getPageData, siteUrl }));
  if (!hasSite) app.setNotFoundHandler(handleNotFound);

  return app;
}
