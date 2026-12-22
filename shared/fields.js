// Field rules shared by the server, the offline engine and the phone forms, so all three agree.
// Each check returns null when the value is fine (or empty and optional) and a plain-English message when not.

/** Phone: optional. Digits with spaces, + - ( ) allowed; 7 to 15 digits; a 10 digit number must be a mobile (starts 6-9) or a landline with its 0. */
export function phoneError(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (!/^[0-9+\-() ]+$/.test(s)) return 'Phone can only have digits, spaces and + - ( ).';
  if ((s.match(/\+/g) ?? []).length > 1 || (s.includes('+') && !s.startsWith('+'))) return 'A + is only allowed at the start of the number.';
  const digits = s.replace(/\D/g, '');
  if (digits.length < 7) return 'This phone number is too short.';
  if (digits.length > 15) return 'This phone number is too long (at most 15 digits).';
  if (digits.length === 10 && !s.startsWith('+') && /^[1-5]/.test(digits)) return 'An Indian mobile number has 10 digits and starts with 6, 7, 8 or 9 (a landline starts with 0).';
  if (/^(\d)\1+$/.test(digits)) return 'That does not look like a real phone number.';
  return null;
}

/** Email: optional here (callers that need it check for empty themselves). */
export function emailError(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (s.length > 254) return 'This email address is too long.';
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s)) return 'Enter a valid email address, like name@example.com.';
  return null;
}

/** A person or business name on one line. */
export function nameError(raw, label = 'Name', max = 120) {
  const s = String(raw ?? '').trim();
  if (!s) return `${label} is required.`;
  if (s.length > max) return `${label} must be at most ${max} characters.`;
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(s)) return `${label} cannot have line breaks.`;
  if (!/[\p{L}\p{N}]/u.test(s)) return `${label} needs at least one letter or number.`;
  return null;
}

/** A non-negative amount or quantity typed by hand: digits and one dot, at most `places` decimals and `maxInt` whole digits. */
export function numberError(raw, label, { places = 2, maxInt = 9, required = false, positive = false } = {}) {
  const s = String(raw ?? '').trim();
  if (!s) return required ? `${label} is required.` : null;
  if (!/^\d*\.?\d*$/.test(s) || s === '.') return `${label} must be a number.`;
  const [i, d = ''] = s.split('.');
  if (i.length > maxInt) return `${label} is too large.`;
  if (d.length > places) return places === 0 ? `${label} must be a whole number for this item.` : `${label} can have at most ${places} decimal places.`;
  if (positive && !(Number(s) > 0)) return `${label} must be more than zero.`;
  return null;
}

/** Strip characters that can never be valid while the user types. */
export function cleanInput(kind, v) {
  const s = String(v ?? '');
  if (kind === 'phone') return s.replace(/[^0-9+\-() ]/g, '').slice(0, 20);
  if (kind === 'digits') return s.replace(/\D/g, '');
  if (kind === 'decimal') { const t = s.replace(/[^0-9.]/g, ''); const k = t.indexOf('.'); return k < 0 ? t : t.slice(0, k + 1) + t.slice(k + 1).replace(/\./g, ''); }
  if (kind === 'single') return s.replace(/[\r\n\t]+/g, ' ');
  return s;
}

/** A real calendar date typed as YYYY-MM-DD. */
export function dateError(raw, label = 'Date') {
  const s = String(raw ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${label} must look like 2026-04-01.`;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return `${label} is not a real date.`;
  if (s < '1900-01-01' || s > '2199-12-31') return `${label} is out of range.`;
  return null;
}

/** Why a bill line cannot be saved when its discount is larger than quantity x rate (null when fine or not yet known). */
export function discountError(qty, rate, discount) {
  if (String(qty ?? '').trim() === '' || String(rate ?? '').trim() === '') return null;
  try {
    const gross = Math.round(Number(qty) * Number(rate) * 100);
    const d = Math.round(Number(discount || 0) * 100);
    if (!(gross >= 0) || !(d > 0)) return null;
    return d > gross ? 'Discount is more than the line amount (quantity × rate). Lower it to save.' : null;
  } catch { return null; }
}

/** The first problem on one bill line (quantity, rate or discount), or null. Empty lines (no item chosen) are ignored, like Save does. */
export function lineError(l, item) {
  if (!l?.stockItemId) return null;
  return numberError(l.qty, 'Quantity', { places: item?.unitDecimals ?? 3, maxInt: 7 })
    ?? numberError(l.rate, 'Rate') ?? numberError(l.discount, 'Discount') ?? discountError(l.qty, l.rate, l.discount);
}
