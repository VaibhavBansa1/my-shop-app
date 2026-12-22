// The words the website and the phone app both use, so one action has one name everywhere.
// Pure functions and data; imported by app/ui/format.js (website) and mobile/src/lib/format.js (phone).
export const ACTION = {
  sale: 'New sale', purchase: 'New purchase', receipt: 'Money in', payment: 'Money out', scan: 'Scan bill',
  parties: 'Customers & suppliers', reports: 'Reports', vouchers: 'Vouchers', stock: 'Stock', home: 'Home',
  settings: 'Settings', appearance: 'Appearance', help: 'Help & glossary',
};
/** One voucher, in singular: "Sale · Test Supplier". Used inside sentences and subtitles. */
export const VOUCHER_TYPES = {
  sales: 'Sales', purchase: 'Purchase', receipt: 'Receipt', payment: 'Payment', contra: 'Contra',
  journal: 'Journal', credit_note: 'Credit Note', debit_note: 'Debit Note', stock_adjustment: 'Stock Adjustment',
};
/** Filter buttons on the voucher list: always plural, to match each other. */
export const VOUCHER_FILTERS = [['', 'All'], ['sales', 'Sales'], ['purchase', 'Purchases'], ['receipt', 'Receipts'], ['payment', 'Payments']];
/** Page title and tab name of the entry form for each kind of voucher: the same words as the Home buttons. */
export const NEW_TITLE = { sales: ACTION.sale, purchase: ACTION.purchase, receipt: ACTION.receipt, payment: ACTION.payment };
export const newTitle = (type) => NEW_TITLE[type] ?? `New ${VOUCHER_TYPES[type] ?? type}`;
export const ROLE_LABEL = { owner: 'Owner', admin: 'Admin', accountant: 'Accountant', cashier: 'Cashier', viewer: 'Viewer' };

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "22 Dec 2026" from "2026-12-22". Same text on every device (no locale differences). */
export const date = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d ?? ''));
  return m ? `${m[3]} ${MONTH[Number(m[2]) - 1]} ${m[1]}` : '';
};
/** Short date for lists: "22 Dec" this year, "22 Dec 2025" for any other year. */
export const shortDate = (d, now) => (d && String(d).slice(0, 4) === String(now).slice(0, 4) ? date(d).slice(0, 6) : date(d));
/** "1 pc", "2 pcs": only pieces are made singular; other units (kg, ltr, box) stay as they are. */
export const unitLabel = (n, symbol) => (symbol === 'pcs' && Number(n) === 1 ? 'pc' : symbol);
export const entries = (n = 0) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
export const billsLabel = (n = 0) => `${n} ${n === 1 ? 'bill' : 'bills'}`;
/** The first letters of an item's name ("Test Gloves" gives "TG"), shown on a tinted square when it has no photo. */
export const monogram = (name) => String(name ?? '?').trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('').toUpperCase() || '?';
/** A bill number made safe for a file name: "INV/26-27/2" gives "INV-26-27-2". */
export const safeFileName = (label, fallback = 'bill') =>
  String(label ?? '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60) || fallback;
