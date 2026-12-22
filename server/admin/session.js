import { createHash, randomBytes } from 'node:crypto';
import { ApiError } from '../lib/errors.js';
import { createAttempts } from './attempts.js';
import { hashPassword, verifyPassword } from './password.js';

const COOKIE = 'balout_admin';
const LIFETIME = 7 * 24 * 60 * 60; // seconds
const IDLE_TIME = 2 * 24 * 60 * 60 * 1000;
const TOUCH_EVERY = 60 * 1000;
// High on purpose: with a low limit, anyone who knows a name could keep its owner out. Guessing is
// held back by the limit per address (routes.js) and by passwords of 12 or more characters.
const MAX_WRONG = 200;
const cookieOptions = {
  path: '/api/v1/admin',
  httpOnly: true,
  sameSite: 'strict',
};

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export function createSessions(repository) {
  // Checked when the name is unknown, so the time an answer takes does not give names away.
  const unusedHash = hashPassword(randomBytes(16).toString('hex'));
  const attempts = createAttempts(MAX_WRONG);
  const usedSince = () => new Date(Date.now() - IDLE_TIME);
  const wrongCredentials = () =>
    new ApiError(401, 'wrong_credentials', 'نام کاربری یا رمز درست نیست.');

  return {
    /** Starts a session for an account whose password was just checked. */
    async start(request, reply, admin) {
      const token = randomBytes(32).toString('base64url');
      const isStored = await repository.addSession({
        admin,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + LIFETIME * 1000),
      });
      if (!isStored) throw wrongCredentials();
      reply.setCookie(COOKIE, token, {
        ...cookieOptions,
        maxAge: LIFETIME,
        // Behind a proxy this needs TRUST_PROXY, or the request looks like plain http.
        secure: request.protocol === 'https' || process.env.NODE_ENV === 'production',
      });
    },

    async signIn(request, reply, { username, password }) {
      attempts.take(username);
      const admin = await repository.findAdmin(username);
      const correct = await verifyPassword(password, admin?.passwordHash ?? (await unusedHash));
      if (!admin || !correct) {
        // Without the name: people type their password into the wrong field.
        request.log.warn({ ip: request.ip }, 'Failed sign-in to the panel');
        throw wrongCredentials();
      }
      attempts.clear(username);
      await this.start(request, reply, admin);
      return admin;
    },

    async signOut(request, reply) {
      const token = request.cookies[COOKIE];
      if (token) await repository.removeSession(hashToken(token));
      reply.clearCookie(COOKIE, cookieOptions);
    },

    signOutOthers: (request) =>
      repository.removeOtherSessions(request.admin.id, hashToken(request.cookies[COOKIE])),

    /** On how many other devices this person is signed in. */
    countOthers: async ({ id }) => (await repository.countSessions(id, usedSince())) - 1,

    /** The signed-in person, or a 401 error. */
    async require(request) {
      const token = request.cookies[COOKIE];
      const session = token && (await repository.findSession(hashToken(token), usedSince()));
      if (!session) throw new ApiError(401, 'signed_out', 'لطفاً دوباره وارد شوید.');
      // Not on every request: a minute more or less does not matter.
      if (Date.now() - session.lastUsedAt > TOUCH_EVERY) {
        await repository.touchSession(hashToken(token));
      }
      return session;
    },
  };
}

/** Refuses changes that another site asks the browser to make with the admin's cookie. */
export async function requireSameOrigin(request) {
  if (request.method === 'GET') return;
  const { origin, host, 'sec-fetch-site': site } = request.headers;
  // Browsers leave Sec-Fetch-Site out on plain http addresses.
  const isSame = site ? site === 'same-origin' : URL.parse(origin)?.host === host;
  if (!isSame) throw new ApiError(403, 'foreign_origin', 'این درخواست از پنل فرستاده نشده است.');
}
