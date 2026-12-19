import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export const MIN_PASSWORD_LENGTH = 12;
const KEY_LENGTH = 32;
// Recommended by OWASP: 32 MB of memory per attempt.
const COST = { N: 2 ** 15, r: 8, p: 3 };

const COMMON = /password|passw0rd|qwerty|asdf|zxcv|admin|balout|iloveyou|1234|4321|1111|0000/g;

/** Length matters most; this only stops what is guessed first. Returns a message, or null when it is fine. */
export function findPasswordProblem(password, username) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `رمز باید دست‌کم ${MIN_PASSWORD_LENGTH.toLocaleString('fa-IR')} حرف باشد.`;
  }
  // What is left without the guessable parts has to be strong on its own.
  const rest = password.toLowerCase().replaceAll(username, '').replace(COMMON, '');
  if (rest.length < 6 || new Set(rest).size < 5) {
    return 'این رمز راحت حدس زده می‌شود. چند کلمهٔ بی‌ربط کنار هم رمز خوبی است.';
  }
  return null;
}

const derive = (password, salt, { N, r, p }) =>
  scryptAsync(password.normalize('NFKC'), salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r });

/** The cost is stored along, so it can be raised later without locking anybody out. */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return [COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password, stored) {
  const [N, r, p, salt, key] = stored.split('$');
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(actual, expected);
}
