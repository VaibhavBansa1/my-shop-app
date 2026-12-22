// Pure date helpers for the date picker (calendar dates as YYYY-MM-DD, no time zones).
const pad = (n) => String(n).padStart(2, '0');
export const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const parts = (ymd) => { const [y, m, d] = String(ymd).split('-').map(Number); return { y, m, d }; };
export const join = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/** Move the day, month or year by `delta`, keeping a real date (31 Jan + 1 month = 28/29 Feb). Years stay 1900..2199. */
export function step(ymd, field, delta) {
  let { y, m, d } = parts(ymd);
  if (field === 'year') y = Math.min(2199, Math.max(1900, y + delta));
  else if (field === 'month') { m += delta; while (m < 1) { m += 12; y -= 1; } while (m > 12) { m -= 12; y += 1; } }
  else if (field === 'day') {
    d += delta;
    while (d < 1) { m -= 1; if (m < 1) { m = 12; y -= 1; } d += daysIn(y, m); }
    while (d > daysIn(y, m)) { d -= daysIn(y, m); m += 1; if (m > 12) { m = 1; y += 1; } }
  }
  y = Math.min(2199, Math.max(1900, y));
  return join(y, m, Math.min(d, daysIn(y, m)));
}
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
