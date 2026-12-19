import { randomBytes } from 'node:crypto';
import { ApiError } from '../lib/errors.js';
import { createTrackingCode } from './tracking-code.js';

const MAX_PER_PHONE = 3;
const DAY = 24 * 60 * 60 * 1000;
const CODE_ATTEMPTS = 5;

export const createLeadService = (repository) => ({
  /** Stores a request once, however often the browser sends it. */
  async submit({ trap, ...lead }) {
    const existing = await repository.findByRequestId(lead.requestId);
    if (existing) return { lead: existing, created: false };

    const since = new Date(Date.now() - DAY);
    if ((await repository.countByPhoneSince(lead.phone, since)) >= MAX_PER_PHONE) {
      throw new ApiError(
        429,
        'too_many_leads',
        'امروز چند درخواست با این شماره ثبت شده است؛ به‌زودی تماس می‌گیریم.',
      );
    }

    const status = trap ? 'spam' : 'new';
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      const stored = await repository.insert({
        ...lead,
        status,
        trackingCode: createTrackingCode(),
        // The tracking code is short and read out loud, so the bot needs a secret of its own.
        chatCode: randomBytes(16).toString('base64url'),
      });
      if (stored) return { lead: stored, created: true };

      // Either the same request arrived twice at once, or the tracking code was taken.
      const duplicate = await repository.findByRequestId(lead.requestId);
      if (duplicate) return { lead: duplicate, created: false };
    }
    throw new Error('Could not create a unique tracking code');
  },
});
