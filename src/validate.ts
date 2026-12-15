// Shared checks for phone and email fields, used by the request form and the growth check.
// The server repeats the same rules in server.js.

/** Persian/Arabic digits become plain numbers; every non-digit is dropped. */
export const digits = (v: string) =>
  v
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");

/**
 * Iranian numbers only: mobile (09xxxxxxxxx) or landline with area code (0xx...).
 * +98, 0098 and a missing leading zero are turned into the 0-prefixed form.
 */
export function normalizePhone(v: string) {
  let d = digits(v);
  if (d.startsWith("0098")) d = `0${d.slice(4)}`;
  else if (d.startsWith("98") && d.length === 12) d = `0${d.slice(2)}`;
  else if (d.startsWith("9") && d.length === 10) d = `0${d}`;
  return d;
}

/** True for a mobile (11 digits) or a landline (10 or 11 digits) number in Iran. */
export const validPhone = (v: string) => /^09\d{9}$/.test(normalizePhone(v)) || /^0[1-8]\d{8,9}$/.test(normalizePhone(v));

/** A plain email address: one @, a dotted domain and a letters-only ending. */
export const validEmail = (v: string) => {
  const s = v.trim();
  return s.length <= 120 && !s.includes("..") && /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(s);
};
