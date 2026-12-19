import { createLeadRepository } from './repository.js';
import { createLeadService } from './service.js';
import { parseLead } from './validation.js';

// Generous, because many phones share one address on Iranian mobile networks.
const rateLimit = { max: 20, timeWindow: '10 minutes' };

export async function leadRoutes(app, { db, bot }) {
  const service = createLeadService(createLeadRepository(db));

  app.post('/leads', { config: { rateLimit } }, async (request, reply) => {
    const { lead, created } = await service.submit(parseLead(request.body));
    // Not awaited: the visitor's answer does not depend on the messenger.
    if (created) bot?.notifyOwner();
    const { trackingCode, createdAt, chatCode } = lead;
    const chat = bot?.chatLink(chatCode) ?? null;
    return reply.code(created ? 201 : 200).send({ data: { trackingCode, createdAt, chat } });
  });
}
