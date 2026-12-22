import { ApiError } from '../lib/errors.js';
import { createAttempts } from './attempts.js';
import { findPasswordProblem, hashPassword, verifyPassword } from './password.js';

const MAX_WRONG = 10;

const rejected = (field, message) =>
  new ApiError(422, 'validation_error', message, [{ field, message }]);

/**
 * What signed-in people do with accounts. Each change asks for their password again, so a panel left
 * open on another computer is not enough. Accounts are only added on the server itself.
 */
export function createAccounts(repository) {
  const attempts = createAttempts(MAX_WRONG);

  async function confirm({ username }, password) {
    attempts.take(username);
    const admin = await repository.findAdmin(username);
    if (!admin || !(await verifyPassword(password, admin.passwordHash))) {
      throw rejected('currentPassword', 'رمز فعلی درست نیست.');
    }
    attempts.clear(username);
    return admin;
  }

  return {
    /** Throws unless this is the person's password. */
    confirm,

    async list(me) {
      const accounts = await repository.findAdmins();
      return accounts.map((account) => ({ ...account, isYou: account.id === me.id }));
    },

    /** Ends every session of this person, also the current one. */
    async changePassword(me, { currentPassword, newPassword }) {
      const admin = await confirm(me, currentPassword);
      if (newPassword === currentPassword) {
        throw rejected('newPassword', 'رمز تازه باید با رمز فعلی فرق کند.');
      }
      const problem = findPasswordProblem(newPassword, me.username);
      if (problem) throw rejected('newPassword', problem);
      const passwordHash = await hashPassword(newPassword);
      if (!(await repository.changePassword(admin, passwordHash))) {
        throw rejected('currentPassword', 'رمز همین حالا از جای دیگری عوض شد. دوباره وارد شوید.');
      }
      return { ...admin, passwordHash, mustChangePassword: false };
    },

    async remove(me, id, { currentPassword }) {
      await confirm(me, currentPassword);
      const result = await repository.removeAdmin(id);
      if (result === 'missing') throw new ApiError(404, 'not_found', 'این حساب پیدا نشد.');
      if (result === 'last') {
        throw new ApiError(409, 'last_account', 'تنها حساب پنل را نمی‌شود حذف کرد.');
      }
    },
  };
}
