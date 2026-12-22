import { buildApp } from './app.js';
import { createBots } from './bot/manager.js';
import { loadConfig } from './config.js';
import { createContentService } from './content/service.js';
import { openDatabase } from './db/client.js';

const config = loadConfig();
const database = await openDatabase({ url: config.databaseUrl });
const content = await createContentService(database.db);
const bots = await createBots({
  db: database.db,
  getContent: content.getContent,
  envBot: config.bot,
  secretKey: config.secretKey,
  webhookBase: config.webhookBase,
});
const app = await buildApp({
  db: database.db,
  content,
  bots,
  trustProxy: config.trustProxy,
  siteUrl: config.siteUrl,
  recoveryKey: config.recoveryKey,
  logLevel: config.logLevel,
  serveSite: true,
});

app.addHook('onClose', async () => {
  await bots.stop();
  await database.close();
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close();
    process.exit(0);
  });
}

try {
  await app.listen({ host: config.host, port: config.port });
  bots.start(app.log);
  if (config.isProduction && !config.trustProxy) {
    app.log.warn(
      'TRUST_PROXY is empty: behind a proxy, all visitors count as one. See docs/deploy.fa.md',
    );
  }
} catch (error) {
  app.log.fatal(error);
  await app.close();
  process.exit(1);
}
