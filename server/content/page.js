import { createHash } from 'node:crypto';

/**
 * What a page is made from: the saved content and the links to the bots that answer now. The same object
 * until something changes, so pages are only made again when they have to.
 */
export function createPageData(content, bots) {
  let saved = null;
  let known = '';
  let data = null;
  return () => {
    const chats = bots?.links() ?? [];
    const key = JSON.stringify(chats);
    if (saved !== content.getSaved() || known !== key) {
      saved = content.getSaved();
      known = key;
      data = chats.length ? { ...saved, chats } : saved;
    }
    return data;
  };
}

/**
 * Serves a built page with the content inside, so visitors and search engines get the right texts at
 * once. `render(data)` makes the HTML; it runs again only after a change.
 */
export function servePage(app, path, getData, render) {
  let data = null;
  let page;
  let etag;

  const handler = async (request, reply) => {
    const current = getData();
    if (data !== current) {
      data = current;
      page = render(data);
      etag = `W/"${createHash('sha256').update(page).digest('base64url').slice(0, 27)}"`;
    }
    reply.header('cache-control', 'no-cache').header('etag', etag);
    if (request.headers['if-none-match'] === etag) return reply.code(304).send();
    return reply.type('text/html; charset=utf-8').send(page);
  };
  app.get(path, handler);
}
