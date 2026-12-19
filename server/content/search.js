import { escapeHtml } from '../../shared/escape-html.js';
import { photoUrl } from '../../shared/page/templates.js';

/** robots.txt and the sitemap. Both need the public address of the site. */
export function registerSearchFiles(app, { content, siteUrl }) {
  // The panel is not listed here: that would only point to it. Its own page says noindex.
  app.get('/robots.txt', async (request, reply) =>
    reply
      .type('text/plain; charset=utf-8')
      .send(`User-agent: *\nDisallow:\n${siteUrl ? `\nSitemap: ${siteUrl}/sitemap.xml\n` : ''}`),
  );
  if (!siteUrl) return;

  app.get('/sitemap.xml', async (request, reply) => {
    const changed = content.getLastChange();
    const images = content
      .getContent()
      .GALLERY.photos.map(({ image }) => `${siteUrl}${photoUrl(image, 'large', '/assets/')}`);
    reply.type('application/xml; charset=utf-8');
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${escapeHtml(siteUrl)}/</loc>${changed ? `\n    <lastmod>${changed.toISOString()}</lastmod>` : ''}
${images.map((url) => `    <image:image><image:loc>${escapeHtml(url)}</image:loc></image:image>`).join('\n')}
  </url>
</urlset>
`;
  });
}
