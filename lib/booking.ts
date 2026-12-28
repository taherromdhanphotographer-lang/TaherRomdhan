/** Field checks shared by the booking form (for friendly messages) and the API (for safety). */

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value: string) => value.length <= 200 && EMAIL_PATTERN.test(value);

/** A street and a town, in any country: only its size is checked. */
export const isValidAddress = (value: string) => value.trim().length >= 3 && value.length <= 200;

/** Loose international check: digits plus + ( ) . - and spaces, with 6 to 15 digits in total. */
export function isValidPhone(value: string): boolean {
  if (value.length > 30 || !/^[+\d\s().-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, "").length;
  return digits >= 6 && digits <= 15;
}

/**
 * A Tunisian number as its 8 digits, or null when it is not one. Spaces and ( ) . - are ignored, and a country code a browser
 * may fill in (+216, 00216) is dropped, so one person is always the same digits.
 */
export function tunisianPhone(value: string): string | null {
  if (value.length > 30 || !/^[+\d\s().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "").replace(/^(00216|216)(?=\d{8}$)/, "");
  return /^\d{8}$/.test(digits) ? digits : null;
}
