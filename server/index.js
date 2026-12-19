import { buildApp } from './app.js';
import { createBot } from './bot/index.js';
import { loadConfig } from './config.js';
import { createContentService } from './content/service.js';
import { openDatabase } from './db/client.js';

const config = loadConfig();
const database = await openDatabase({ url: config.databaseUrl });
const content = await createContentService(database.db);
const bot =
  config.bot && createBot({ db: database.db, getContent: content.getContent, ...config.bot });
const app = await buildApp({
  db: database.db,
  content,
  bot,
  trustProxy: config.trustProxy,
  siteUrl: config.siteUrl,
  logLevel: config.logLevel,
  serveSite: true,
});

app.addHook('onClose', async () => {
  await bot?.stop();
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
  bot?.start(app.log);
} catch (error) {
  app.log.fatal(error);
  await app.close();
  process.exit(1);
}
