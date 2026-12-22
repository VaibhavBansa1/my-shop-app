// Reading a typed or printed amount. Kept in its own file so invoiceParser.js and invoiceItems.js do not import each other.
/** "1,23,456.78" | "₹ 450.00" | "450/-" -> 123456.78 ; null if not a number */
export function parseAmount(s) {
  if (s == null) return null;
  const t = String(s).replace(/[₹]|rs\.?|inr/gi, '').replace(/\/-$/, '').replace(/,/g, '').trim();
  if (!/^-?\d+(\.\d{1,3})?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
