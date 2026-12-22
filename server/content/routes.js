import { z } from 'zod';
import { ApiError } from '../lib/errors.js';
import { SECTIONS } from './validation.js';

const MAX_TEXT = 128 * 1024;
const MAX_IMAGE = 10 * 1024 * 1024;
// A page shows up to 24 photos, and many phones share one address on Iranian mobile networks.
const imageLimit = { max: 600, timeWindow: '1 minute' };
const uploadLimit = { max: 60, timeWindow: '10 minutes' };

const imageParams = z.object({ id: z.uuid(), size: z.enum(['large', 'small']) });
const notFound = (message) => new ApiError(404, 'not_found', message);

/** Open to everyone: what the site shows anyway. */
export async function contentRoutes(app, { content, getPageData }) {
  // Only used in development; the built page already holds it, see page.js.
  app.get('/content', async () => ({ data: getPageData() }));

  app.get('/images/:id/:size', { config: { rateLimit: imageLimit } }, async (request, reply) => {
    const params = imageParams.safeParse(request.params);
    const data = params.success && (await content.findImage(params.data.id, params.data.size));
    if (!data) throw notFound('این عکس پیدا نشد.');
    // A changed picture gets a new id.
    reply.header('cache-control', 'public, max-age=31536000, immutable').type('image/webp');
    return data;
  });
}

/** Registered inside the secured part of the admin routes. */
export async function contentAdminRoutes(app, { content }) {
  app.addContentTypeParser(
    ['image/jpeg', 'image/png', 'image/webp'],
    { parseAs: 'buffer' },
    async (request, body) => body,
  );

  const readSection = ({ params }) => {
    if (!SECTIONS.includes(params.section)) throw notFound('این بخش پیدا نشد.');
    return params.section;
  };

  app.get('/content', async () => ({ data: content.getEditable() }));

  app.put('/content/:section', { bodyLimit: MAX_TEXT }, async (request) => {
    await content.save(readSection(request), request.body, request.admin.username);
    return { data: content.getEditable() };
  });

  /** Back to the text the site came with. */
  app.delete('/content/:section', async (request) => {
    await content.reset(readSection(request));
    return { data: content.getEditable() };
  });

  app.post(
    '/images',
    { bodyLimit: MAX_IMAGE, config: { rateLimit: uploadLimit } },
    async (request, reply) => {
      if (!Buffer.isBuffer(request.body)) throw new ApiError(415, 'bad_image', 'یک عکس بفرستید.');
      const id = await content.addImage(request.body, request.admin.username);
      return reply.code(201).send({ data: { id } });
    },
  );
}
