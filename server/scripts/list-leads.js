/** Prints the latest requests. Stop the dev server first: the local database allows one process. */
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/client.js';
import { createLeadRepository } from '../leads/repository.js';

const { db, close } = await openDatabase({ url: loadConfig().databaseUrl });
const latest = await createLeadRepository(db).findLatest(20);
console.table(
  latest.map(({ trackingCode, status, name, phone, projectType, area, createdAt }) => ({
    trackingCode,
    status,
    name,
    phone,
    projectType,
    area,
    createdAt: createdAt.toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }),
  })),
);
await close();
