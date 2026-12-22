const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n) => { const v = Number(n ?? 0); return `${v < 0 ? '−' : ''}₹${inr.format(Math.abs(v))}`; };
export const amount = (n) => inr.format(Number(n ?? 0));
export const qty = (n) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(Number(n ?? 0));
import { date, shortDate as shortDateOn, unitLabel, entries, billsLabel, VOUCHER_TYPES, VOUCHER_FILTERS, ROLE_LABEL, ACTION } from '../../../shared/labels.js';
export { date, unitLabel, entries, billsLabel, VOUCHER_TYPES, VOUCHER_FILTERS, ROLE_LABEL, ACTION };
/** Local calendar date YYYY-MM-DD (not UTC: a sale at 1 am IST belongs to today). */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const monthStart = () => `${today().slice(0, 8)}01`;
export const shortDate = (d, now = today()) => shortDateOn(d, now);
