import crypto from "node:crypto";

// No 0/O, 1/l/I: easy to read out over the phone.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** A random temporary password, 12 characters, for a new login or a reset. */
export function generatePassword(): string {
  const body = Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
  return `${body}#${crypto.randomInt(10)}`;
}

/** Store as `sessionsValidAfter`: every sign-in issued before now stops working. */
export function sessionCutoff(): Date {
  return new Date();
}
