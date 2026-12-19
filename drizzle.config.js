import { defineConfig } from 'drizzle-kit';

/** Only for `npm run db:generate`; the server applies the migrations when it starts. */
export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema.js',
  out: './server/db/migrations',
});
