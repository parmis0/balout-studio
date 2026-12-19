/** An expected problem; its message is safe to show to the visitor. */
export class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const CLIENT_ERRORS = {
  413: ['payload_too_large', 'متن درخواست بیش از حد طولانی است.'],
  415: ['unsupported_media_type', 'فرمت درخواست پشتیبانی نمی‌شود.'],
  429: ['rate_limited', 'تعداد درخواست‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید.'],
};

const body = (code, message, details) => ({
  error: { code, message, ...(details && { details }) },
});

export function handleError(error, request, reply) {
  if (error instanceof ApiError) {
    return reply.code(error.statusCode).send(body(error.code, error.message, error.details));
  }

  const status = error.statusCode;
  if (status >= 400 && status < 500) {
    const [code, message] = CLIENT_ERRORS[status] ?? ['bad_request', 'درخواست نامعتبر است.'];
    return reply.code(status).send(body(code, message));
  }

  // Only the cause is logged: a failed query's own message holds the customer's data.
  const { message, stack, code } = error.cause ?? error;
  request.log.error({ code, message, stack }, 'Unexpected error');
  return reply.code(500).send(body('internal_error', 'خطایی در سرور پیش آمد. دوباره امتحان کنید.'));
}

export const handleNotFound = (request, reply) =>
  reply.code(404).send(body('not_found', 'چیزی در این نشانی نیست.'));
