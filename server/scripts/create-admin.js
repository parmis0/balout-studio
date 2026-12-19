/**
 * Makes an account for the admin panel, or sets a new password for an existing one.
 * Stop the dev server first: the local database allows one process.
 */
import { connect } from 'node:net';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { findPasswordProblem, hashPassword, MIN_PASSWORD_LENGTH } from '../admin/password.js';
import { createAdminRepository } from '../admin/repository.js';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/client.js';

const isServerRunning = (port) =>
  new Promise((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => resolve(true)).once('error', () => resolve(false));
    socket.once('connect', () => socket.destroy());
  });

/** Asks in the terminal; what is typed for a password is not shown. */
function createPrompt() {
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const lines = createInterface({ input: process.stdin, output, terminal: true });
  return {
    ask: (question) => lines.question(question),
    async askHidden(question) {
      process.stdout.write(question);
      hidden = true;
      const answer = await lines.question('');
      hidden = false;
      process.stdout.write('\n');
      return answer;
    },
    close: () => lines.close(),
  };
}

async function askAccount() {
  const prompt = createPrompt();
  try {
    const username = (await prompt.ask('Username (for example: admin): ')).trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,60}$/.test(username)) {
      throw new Error('Use 2 or more English letters or digits for the username.');
    }
    const password = await prompt.askHidden(
      `Password (at least ${MIN_PASSWORD_LENGTH} characters; nothing is shown while you type): `,
    );
    if (findPasswordProblem(password, username)) {
      throw new Error(
        'This password is too short or too easy to guess. Try a few unrelated words.',
      );
    }
    if (password !== (await prompt.askHidden('The same password again: '))) {
      throw new Error('The two passwords are different.');
    }
    const answer = await prompt.ask(
      'Is this account for someone else? They then have to choose their own password (y/n): ',
    );
    return { username, password, mustChangePassword: /^y/i.test(answer.trim()) };
  } finally {
    prompt.close();
  }
}

const { databaseUrl, port } = loadConfig();
try {
  if (!databaseUrl && (await isServerRunning(port))) {
    throw new Error('The server is running. Stop "npm run dev" with Ctrl+C first, then try again.');
  }
  const { username, password, mustChangePassword } = await askAccount();
  const { db, close } = await openDatabase({ url: databaseUrl });
  const hash = await hashPassword(password);
  await createAdminRepository(db).saveAdmin(username, hash, { mustChangePassword });
  await close();
  console.log(`Done. Start the site and sign in at /admin as "${username}".`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
