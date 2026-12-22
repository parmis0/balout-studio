import { z } from 'zod';
import { ApiError } from '../lib/errors.js';
import { PLATFORMS } from './platforms.js';

const changeLimit = { max: 20, timeWindow: '15 minutes' };
const testLimit = { max: 10, timeWindow: '1 minute' };

const params = z.object({ platform: z.enum(Object.keys(PLATFORMS)) });
const password = z.string().min(1).max(200);
const confirmation = z.object({ currentPassword: password });
const connection = z.object({
  currentPassword: password,
  token: z
    .string()
    .trim()
    .max(200)
    .regex(/^\d+:[\w-]+$/),
});

/** Where the messengers bring messages when the bots do not fetch them. The key keeps others out. */
export async function botWebhookRoutes(app, { bots }) {
  // A message of 4096 letters that answers another long one, with every letter written as \uXXXX.
  const options = { bodyLimit: 1024 * 1024 };
  app.post('/bots/:platform/:key', options, async (request) => {
    const { platform, key } = request.params;
    const update = request.body;
    const isKnown = update instanceof Object && (await bots.receive(platform, key, update));
    if (!isKnown) throw new ApiError(404, 'not_found', 'چنین نشانی‌ای نیست.');
    return { ok: true };
  });
}

/**
 * The bots page. Registered inside the secured part of the admin routes. A token is only taken in, no
 * answer ever holds one. Whoever controls a bot reads what customers write, so each change asks for the
 * password again.
 */
export async function botAdminRoutes(app, { bots, confirm }) {
  const list = () => ({ data: bots.describe() });

  function readPlatform(request) {
    const result = params.safeParse(request.params);
    if (!result.success) throw new ApiError(404, 'not_found', 'این پیام‌رسان پیدا نشد.');
    return result.data.platform;
  }

  async function readConfirmed(request, schema) {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      const field = result.error.issues[0].path[0] ?? 'token';
      const message =
        field === 'token'
          ? 'این شبیه توکن نیست. توکن یک عدد، دونقطه و یک رشتهٔ بلند است.'
          : 'رمز پنل را بنویسید.';
      throw new ApiError(422, 'validation_error', message, [{ field, message }]);
    }
    await confirm(request.admin, result.data.currentPassword);
    return result.data;
  }

  // Another server may have changed something, see manager.js.
  app.addHook('preHandler', () => bots.refresh());

  app.get('/bots', async () => list());

  app.put('/bots/:platform', { config: { rateLimit: changeLimit } }, async (request) => {
    const platform = readPlatform(request);
    const { token } = await readConfirmed(request, connection);
    const ownerLink = await bots.connect(platform, token);
    request.log.info({ platform }, 'Bot connected in the panel');
    return { ...list(), meta: { ownerLink } };
  });

  app.post('/bots/:platform/owner-link', async (request) => {
    const platform = readPlatform(request);
    await readConfirmed(request, confirmation);
    return { data: await bots.createOwnerLink(platform) };
  });

  // Not DELETE: it carries the password, and some proxies drop the body of a DELETE.
  app.post('/bots/:platform/removal', async (request) => {
    const platform = readPlatform(request);
    await readConfirmed(request, confirmation);
    await bots.disconnect(platform);
    request.log.info({ platform }, 'Bot disconnected in the panel');
    return list();
  });

  app.post('/bots/:platform/test', { config: { rateLimit: testLimit } }, async (request) => {
    await bots.sendTest(readPlatform(request));
    return { data: null };
  });
}
