import "server-only";
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

/** Hashing and comparing secrets (client access codes, the admin password). Server-only. */

/** Upper-case letters and digits; no 0, O, 1, I or L, which are easy to mix up when read aloud. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** "K7M2Q-9XR4T": ten characters, about 49 bits, easy to dictate or paste. */
export function generateAccessCode(): string {
  const chars = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]);
  return `${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

/** Codes are typed by people: ignore case, spaces and dashes. */
export const normalizeCode = (code: string) => code.toUpperCase().replace(/[\s-]/g, "");

/** `scrypt$<salt>$<hash>`, hex. Slow on purpose, so a stolen file cannot be brute-forced quickly. */
export function hashSecret(secret: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(secret, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifySecret(secret: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(secret, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Compares two strings in constant time (the digests have the same length whatever the inputs). */
export function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}
