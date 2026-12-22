import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from '../lib/errors.js';
import { findPasswordProblem, hashPassword } from './password.js';

const hash = (text) => createHash('sha256').update(text).digest('hex');
const rejected = (field, message) =>
  new ApiError(422, 'validation_error', message, [{ field, message }]);

/**
 * For somebody who forgot their name or password. They prove to be the owner with ADMIN_RECOVERY_KEY, which
 * only who controls the server can set. A key works once, so one that is left there opens nothing.
 */
export function createRecovery(repository, recoveryKey) {
  async function check(key) {
    if (!recoveryKey) {
      throw new ApiError(
        409,
        'recovery_off',
        'روی سرور کلید بازیابی نیست، یا کوتاه‌تر از ۳۲ حرف است. مرحله‌های بالا را انجام دهید و سایت را دوباره منتشر کنید.',
      );
    }
    if (!timingSafeEqual(Buffer.from(hash(key)), Buffer.from(hash(recoveryKey)))) {
      throw rejected('key', 'این کلید با کلید روی سرور یکی نیست.');
    }
    if (await repository.isRecoveryKeyUsed(hash(key))) throw used();
  }
  const used = () =>
    rejected('key', 'این کلید یک بار استفاده شده است. کلید تازه بسازید و روی سرور بگذارید.');

  return {
    /** The names somebody can choose from. */
    async listNames({ key }) {
      await check(key);
      return (await repository.findAdmins()).map(({ username }) => username);
    },

    /** Sets the password and ends every session of that account. Without any account it makes the first. */
    async reset({ key, username, newPassword }) {
      await check(key);
      const problem = findPasswordProblem(newPassword, username);
      if (problem) throw rejected('newPassword', problem);
      const result = await repository.recoverAdmin({
        keyHash: hash(key),
        username,
        passwordHash: await hashPassword(newPassword),
      });
      if (result === 'used') throw used();
      if (result === 'missing') throw rejected('username', 'این نام کاربری در پنل نیست.');
      return repository.findAdmin(username);
    },
  };
}
