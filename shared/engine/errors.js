// Errors raised by the offline engine. They carry the same fields the phone app reads from the
// server's error replies (status, code, message), so screens behave the same in both modes.
export class EngineError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const badRequest = (m) => new EngineError(400, 'bad_request', m);
export const notFound = (m = 'Not found.') => new EngineError(404, 'not_found', m);
export const conflict = (m) => new EngineError(409, 'conflict', m);
export const forbidden = (m = 'Not allowed.') => new EngineError(403, 'forbidden', m);
export const invalid = (m) => new EngineError(422, 'validation_failed', m);
