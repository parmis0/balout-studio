import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const VERSION = 'v1';
const encode = (buffer) => buffer.toString('base64url');
const decode = (text) => Buffer.from(text, 'base64url');

/**
 * Locks secrets before they go into the database (AES-256-GCM), so a copy of the database alone is of no
 * use. `label` is bound to the result: what was locked for one place cannot be opened in another.
 */
export function createSecretBox(secretKey) {
  const key = Buffer.from(hkdfSync('sha256', secretKey, '', 'balout bot tokens', 32));

  return {
    lock(text, label) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(label));
      const locked = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return [VERSION, encode(iv), encode(cipher.getAuthTag()), encode(locked)].join('.');
    },

    /** Null when it was locked with another key or was changed. */
    open(sealed, label) {
      const [version, iv, tag, locked] = sealed.split('.');
      if (version !== VERSION) return null;
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, decode(iv), { authTagLength: 16 })
          .setAAD(Buffer.from(label))
          .setAuthTag(decode(tag));
        return Buffer.concat([decipher.update(decode(locked)), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}
