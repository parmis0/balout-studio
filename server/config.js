import { z } from 'zod';

const emptyAsMissing = (value) => (value === '' ? undefined : value);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().optional(),
    PORT: z.coerce.number().int().min(0).max(65535).default(3000),
    DATABASE_URL: z.string().optional(),
    // Addresses of the reverse proxies in front of the server; needed to see the visitor's real IP.
    TRUST_PROXY: z
      .string()
      .trim()
      .transform((text) => (text === '0' ? '' : text))
      .refine((text) => !/^\d+$/.test(text), 'needs addresses, for example loopback,uniquelocal')
      .default(''),
    // Public address of the site, for search engines and link previews.
    SITE_URL: z.preprocess(
      emptyAsMissing,
      z
        .url({
          protocol: /^https?$/,
          error: 'needs the full address, for example https://example.com',
        })
        .transform((url) => new URL(url).origin)
        .optional(),
    ),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
    // Without a token the site works as before, only without the bot.
    BOT_TOKEN: z.preprocess(
      emptyAsMissing,
      z
        .string()
        .trim()
        .regex(/^\d+:[\w-]+$/, 'does not look like a token from BotFather')
        .optional(),
    ),
    BOT_PLATFORM: z.preprocess(emptyAsMissing, z.enum(['telegram', 'bale']).default('telegram')),
    BOT_OWNER_ID: z.preprocess(emptyAsMissing, z.coerce.number().int().positive().optional()),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.DATABASE_URL, {
    path: ['DATABASE_URL'],
    message: 'required in production',
  });

/** Reads the environment and stops with a readable message when something is wrong. */
export function loadConfig(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map(
      ({ path, message }) => `${path.join('.')}: ${message}`,
    );
    throw new Error(`Invalid environment. ${problems.join('; ')}`);
  }

  const { NODE_ENV, HOST, PORT, DATABASE_URL, TRUST_PROXY, SITE_URL, LOG_LEVEL } = result.data;
  const { BOT_TOKEN, BOT_PLATFORM, BOT_OWNER_ID } = result.data;
  const isProduction = NODE_ENV === 'production';
  return {
    isProduction,
    host: HOST || (isProduction ? '0.0.0.0' : '127.0.0.1'),
    port: PORT,
    databaseUrl: DATABASE_URL || null,
    trustProxy: TRUST_PROXY,
    siteUrl: SITE_URL ?? null,
    logLevel: LOG_LEVEL,
    bot: BOT_TOKEN
      ? { token: BOT_TOKEN, platform: BOT_PLATFORM, ownerId: BOT_OWNER_ID ?? null }
      : null,
  };
}
