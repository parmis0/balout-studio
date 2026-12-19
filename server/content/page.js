import { createHash } from 'node:crypto';

/**
 * Serves a built page with the content inside, so visitors and search engines get the right texts at
 * once. `render(saved)` makes the HTML; it runs again only after a change.
 */
export function servePage(app, path, getSaved, render) {
  let saved = null;
  let page;
  let etag;

  const handler = async (request, reply) => {
    if (saved !== getSaved()) {
      saved = getSaved();
      page = render(saved);
      etag = `W/"${createHash('sha256').update(page).digest('base64url').slice(0, 27)}"`;
    }
    reply.header('cache-control', 'no-cache').header('etag', etag);
    if (request.headers['if-none-match'] === etag) return reply.code(304).send();
    return reply.type('text/html; charset=utf-8').send(page);
  };
  app.get(path, handler);
}
