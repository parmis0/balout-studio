import { z } from 'zod';
import { LEAD_STATUSES } from '../../shared/lead-status.js';
import { ApiError } from '../lib/errors.js';
import { removeControlCharacters } from '../lib/text.js';

const cleanText = (max) => z.string().max(max).transform(removeControlCharacters);

const schemas = {
  credentials: z.object({
    username: z.string().trim().toLowerCase().min(1).max(60),
    password: z.string().min(1).max(200),
  }),
  password: z.object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z.string().min(1).max(200),
  }),
  recoveryKey: z.object({ key: z.string().trim().min(1).max(200) }),
  recovery: z.object({
    key: z.string().trim().min(1).max(200),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{2,60}$/),
    newPassword: z.string().min(1).max(200),
  }),
  confirmation: z.object({ currentPassword: z.string().min(1).max(200) }),
  list: z.object({
    status: z.enum(LEAD_STATUSES).optional(),
    q: cleanText(80).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
  }),
  id: z.object({ id: z.uuid() }),
  noteId: z.object({ id: z.uuid(), noteId: z.uuid() }),
  status: z.object({ status: z.enum(LEAD_STATUSES) }),
  message: z.object({ text: cleanText(3000).pipe(z.string().min(1)) }),
  note: z.object({ text: cleanText(2000).pipe(z.string().min(1)) }),
};

export function parse(name, input) {
  const result = schemas[name].safeParse(input);
  if (result.success) return result.data;
  throw new ApiError(422, 'validation_error', 'اطلاعات فرستاده‌شده درست نیست.');
}
