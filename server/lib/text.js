// Everything below the space, except the line break.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0009\u000b-\u001f\u007f]/g;

/** PostgreSQL rejects NUL, and the others only serve to break logs and messages. */
export const removeControlCharacters = (text) => text.replace(CONTROL_CHARACTERS, ' ').trim();
