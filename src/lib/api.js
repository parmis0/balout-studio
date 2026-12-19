const TIMEOUT = 15_000;
const UPLOAD_TIMEOUT = 120_000;

/** `details` lists the rejected fields: [{ field, message }]. `code` is 'network' without an answer. */
export class RequestError extends Error {
  constructor({ code, message, details = [] }) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

/** Calls the API and returns the whole answer: { data, meta }. `data` is JSON or a file. */
export async function callApi(method, path, data) {
  const isFile = data instanceof Blob;
  let response;
  let body;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      ...(data && {
        headers: { 'Content-Type': isFile ? data.type : 'application/json' },
        body: isFile ? data : JSON.stringify(data),
      }),
      signal: AbortSignal.timeout(isFile ? UPLOAD_TIMEOUT : TIMEOUT),
    });
    body = await response.json();
  } catch {
    throw new RequestError({ code: 'network', message: 'ارتباط با سرور برقرار نشد.' });
  }
  if (!response.ok) {
    throw new RequestError(body.error ?? { code: 'unknown', message: 'درخواست ثبت نشد.' });
  }
  return body;
}

export const postJson = async (path, data) => (await callApi('POST', path, data)).data;

/** Random UUID; crypto.randomUUID is missing on plain http addresses, such as a phone on the local network. */
export function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
