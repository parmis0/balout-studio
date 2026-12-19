import { z } from 'zod';
import { LEAD_MESSAGES } from '../../shared/messages.js';
import { isMobileNumber, normalizePhone } from '../../shared/phone.js';
import { ApiError } from '../lib/errors.js';
import { removeControlCharacters as clean } from '../lib/text.js';

const requiredText = (max, message) =>
  z
    .string(message)
    .max(max, 'این متن طولانی است.')
    .transform(clean)
    .pipe(z.string().min(1, message));

const optionalText = (max) =>
  z
    .string()
    .max(max, 'این متن طولانی است.')
    .nullish()
    .transform((text) => (text ? clean(text) || null : null));

const leadSchema = z.object({
  requestId: z.uuid(),
  name: requiredText(80, LEAD_MESSAGES.name),
  phone: z
    .string(LEAD_MESSAGES.phone)
    .max(30, LEAD_MESSAGES.phone)
    .transform(normalizePhone)
    .refine(isMobileNumber, LEAD_MESSAGES.phone),
  projectType: requiredText(60, 'نوع کار را انتخاب کنید.'),
  area: optionalText(80),
  preferredTime: optionalText(30),
  message: optionalText(2000),
  estimate: optionalText(1000),
  // Hidden from people; only bots fill it in.
  trap: optionalText(200),
});

export function parseLead(input) {
  const result = leadSchema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
  throw new ApiError(422, 'validation_error', 'لطفاً اطلاعات فرم را بررسی کنید.', details);
}
