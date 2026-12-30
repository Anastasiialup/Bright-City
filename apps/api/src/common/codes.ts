import { randomInt } from 'node:crypto';

/** Без 0/O та 1/I: код можуть диктувати вголос. 32^10 варіантів не перебрати. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const newCode = (length = 10) => Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
