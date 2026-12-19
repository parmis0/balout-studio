import { randomInt } from 'node:crypto';

// No 0/O, 1/I/L: the code is read out over the phone.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 6;

export const createTrackingCode = () =>
  `BL-${Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;
