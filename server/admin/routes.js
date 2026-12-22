import { botAdminRoutes } from '../bot/routes.js';
import { contentAdminRoutes } from '../content/routes.js';
import { ApiError } from '../lib/errors.js';
import { createAccounts } from './accounts.js';
import { createRecovery } from './recovery.js';
import { createAdminRepository } from './repository.js';
import { createSessions, requireSameOrigin } from './session.js';
import { parse } from './validation.js';

const PAGE_SIZE = 20;
const DAYS_SHOWN = 14;
const DAY = 24 * 60 * 60 * 1000;
const dayInIran = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' });
const signInLimit = { max: 10, timeWindow: '15 minutes' };
const messageLimit = { max: 30, timeWindow: '1 minute' };
const notFound = () => new ApiError(404, 'not_found', 'این درخواست پیدا نشد.');

const describe = ({ username, mustChangePassword }) => ({ username, mustChangePassword });

/** Everything below /api/v1/admin. Only signing in and recovery work without a session. */
export async function adminRoutes(app, { db, content, bots, recoveryKey }) {
  const repository = createAdminRepository(db);
  const sessions = createSessions(repository);
  const accounts = createAccounts(repository);
  const recovery = createRecovery(repository, recoveryKey);

  app.addHook('onRequest', requireSameOrigin);
  app.addHook('onSend', async (request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.post('/session', { config: { rateLimit: signInLimit } }, async (request, reply) => {
    const credentials = parse('credentials', request.body);
    return { data: describe(await sessions.signIn(request, reply, credentials)) };
  });

  app.post('/recovery', { config: { rateLimit: signInLimit } }, async (request) => ({
    data: { usernames: await recovery.listNames(parse('recoveryKey', request.body)) },
  }));

  app.put('/recovery', { config: { rateLimit: signInLimit } }, async (request, reply) => {
    const admin = await recovery.reset(parse('recovery', request.body));
    await sessions.start(request, reply, admin);
    request.log.warn({ ip: request.ip }, 'Password of the panel set with the recovery key');
    return { data: describe(admin) };
  });

  await app.register(async (secured) => {
    secured.decorateRequest('admin', null);
    secured.addHook('onRequest', async (request) => {
      request.admin = await sessions.require(request);
      if (request.admin.mustChangePassword && !request.routeOptions.config.allowsOldPassword) {
        throw new ApiError(403, 'password_change_required', 'اول رمز خودتان را بگذارید.');
      }
    });

    await secured.register(contentAdminRoutes, { content });
    if (bots) await secured.register(botAdminRoutes, { bots, confirm: accounts.confirm });

    const leadWithHistory = async (id) => {
      const lead = await repository.findLead(id);
      if (!lead) throw notFound();
      const messengers = (await bots?.findMessengers(id)) ?? [];
      return { data: { ...lead, messengers } };
    };

    const open = { config: { allowsOldPassword: true } };

    secured.get('/session', open, async ({ admin }) => ({ data: describe(admin) }));

    secured.delete('/session', open, async (request, reply) => {
      await sessions.signOut(request, reply);
      return { data: null };
    });

    secured.delete('/sessions/others', async (request) => {
      await sessions.signOutOthers(request);
      return { data: null };
    });

    secured.put('/password', open, async (request, reply) => {
      const admin = await accounts.changePassword(request.admin, parse('password', request.body));
      await sessions.start(request, reply, admin);
      request.log.info({ ip: request.ip }, 'Password of the panel changed');
      return { data: describe(admin) };
    });

    secured.get('/accounts', async ({ admin }) => {
      const [data, otherSessions] = await Promise.all([
        accounts.list(admin),
        sessions.countOthers(admin),
      ]);
      return { data, meta: { otherSessions } };
    });

    // Not DELETE: it carries the password, and some proxies drop the body of a DELETE.
    secured.post('/accounts/:id/removal', async (request) => {
      const { id } = parse('id', request.params);
      await accounts.remove(request.admin, id, parse('confirmation', request.body));
      request.log.info({ ip: request.ip }, 'Account of the panel removed');
      return { data: null };
    });

    secured.get('/leads', async (request) => {
      const { status, q, page } = parse('list', request.query);
      const [{ rows, total }, counts] = await Promise.all([
        repository.findLeads({
          status,
          search: q,
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
        }),
        repository.countByStatus(),
      ]);
      const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
      return { data: rows, meta: { total, page, pageCount, counts } };
    });

    /** Every one of the last days, oldest first, also those without a request. */
    secured.get('/leads/days', async () => {
      const now = Date.now();
      const rows = await repository.countByDay(new Date(now - DAYS_SHOWN * DAY));
      const totals = new Map(rows.map(({ day, total }) => [day, total]));
      const data = Array.from({ length: DAYS_SHOWN }, (_, i) => {
        const day = dayInIran.format(now - (DAYS_SHOWN - 1 - i) * DAY);
        return { day, total: totals.get(day) ?? 0 };
      });
      return { data };
    });

    secured.get('/leads/:id', ({ params }) => leadWithHistory(parse('id', params).id));

    // Changes answer with the request and its new history.
    secured.patch('/leads/:id', async ({ params, body, admin }) => {
      const { id } = parse('id', params);
      const { status } = parse('status', body);
      if (!(await repository.setStatus(id, status, admin.username))) throw notFound();
      return leadWithHistory(id);
    });

    secured.post('/leads/:id/notes', async ({ params, body, admin }, reply) => {
      const { id } = parse('id', params);
      const { text } = parse('note', body);
      await leadWithHistory(id);
      await repository.addNote(id, text, admin.username);
      return reply.code(201).send(await leadWithHistory(id));
    });

    /** Goes to the customer through the bot, and into the history. */
    secured.post(
      '/leads/:id/messages',
      { config: { rateLimit: messageLimit } },
      async ({ params, body, admin }, reply) => {
        const { id } = parse('id', params);
        const { text } = parse('message', body);
        await leadWithHistory(id);
        if (!bots) throw new ApiError(409, 'bot_off', 'اول در بخش «ربات‌ها» یک ربات وصل کنید.');
        const messenger = await bots.sendToCustomer(id, text);
        await repository.addMessage(id, `${messenger}: ${text}`, admin.username);
        return reply.code(201).send(await leadWithHistory(id));
      },
    );

    secured.delete('/leads/:id/notes/:noteId', async ({ params }) => {
      const { id, noteId } = parse('noteId', params);
      if (!(await repository.removeNote(id, noteId))) throw notFound();
      return leadWithHistory(id);
    });
  });
}
