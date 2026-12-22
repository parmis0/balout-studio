import { mkdir } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const migrationsFolder = fileURLToPath(new URL('./migrations', import.meta.url));
const LOCAL_FOLDER = fileURLToPath(new URL('../../.data/db', import.meta.url));

// No connection, or a database that is still starting (57P03); not a wrong password or address.
const isUnreachable = ({ code, message = '' }) =>
  ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', '57P03'].includes(code) ||
  /timeout|terminated unexpectedly/i.test(message);

async function connectPostgres(url) {
  const [{ Pool }, { drizzle }, { migrate }] = await Promise.all([
    import('pg'),
    import('drizzle-orm/node-postgres'),
    import('drizzle-orm/node-postgres/migrator'),
  ]);
  const pool = new Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 5000 });
  // Without a listener, a dropped idle connection would stop the process.
  pool.on('error', (error) => console.error('Database connection lost:', error.message));
  return { db: drizzle({ client: pool }), migrate, close: () => pool.end() };
}

/** PGlite is PostgreSQL inside Node.js: nothing to install for development and tests. */
async function connectLocal(folder) {
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  if (folder) await mkdir(folder, { recursive: true });
  const client = await PGlite.create(folder);
  return { db: drizzle({ client }), migrate, close: () => client.close() };
}

/** A database that sleeps when idle, as Neon's does, may refuse the first connections. */
export async function retryWhileUnreachable(run, { attempts = 4, delay = 500 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt === attempts || !isUnreachable(error.cause ?? error)) throw error;
      await wait(delay * attempt);
    }
  }
}

/**
 * Connects and applies pending migrations.
 * Without a `url` a local database in .data/db is used, or a temporary one with `inMemory`.
 */
export async function openDatabase({ url = null, inMemory = false } = {}) {
  const { db, migrate, close } = url
    ? await connectPostgres(url)
    : await connectLocal(inMemory ? undefined : LOCAL_FOLDER);
  try {
    await retryWhileUnreachable(() => migrate(db, { migrationsFolder }));
  } catch (error) {
    await close();
    throw error;
  }
  return { db, close };
}
