// Request schemas (zod). Money/quantity values are accepted as numbers or decimal
// strings and converted to integers in the services.
import { z } from 'zod';
import { isValidGstin } from '../shared/gstin.js';
import { phoneError } from '../shared/fields.js';

/** Partial schema for PATCH: every field optional and *no defaults applied*. */
export function patchOf(obj) {
  const shape = {};
  for (const [k, v] of Object.entries(obj.shape)) {
    let inner = v;
    while (inner instanceof z.ZodDefault || inner instanceof z.ZodOptional) inner = inner.unwrap();
    shape[k] = inner.optional();
  }
  return z.object(shape).strict();
}

const trimmed = (max) => z.string().trim().max(max);
// Single-line names: no control characters or line breaks (they end up in email subjects, PDFs, CSVs).
const NO_CONTROL = /^[^\u0000-\u001f\u007f\u2028\u2029]*$/;
const name = (max) => trimmed(max).regex(NO_CONTROL, 'Use plain text without line breaks or special control characters');
export const uuid = z.uuid();
// Typed by hand, so ".5" and "5." are accepted and tidied to "0.5" and "5".
const tidy = (v) => v.replace(/^(-?)\./, '$10.').replace(/\.$/, '');
const decimal = z.union([z.number().finite(), z.string().trim().regex(/^-?(\d{1,12}(\.\d{0,3})?|\.\d{1,3})$/).transform(tidy)]);
const nonNeg = (label) => decimal.refine((v) => Number(v) >= 0, `${label} cannot be negative`);
// Strict calendar check: JavaScript's Date.parse accepts 2026-02-30 (rolling over to March), so round-trip it.
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= '1900-01-01' && s <= '2199-12-31';
}, 'This date does not exist');
const gstin = z.string().trim().toUpperCase()
  .regex(/^[0-9]{2}[A-Z0-9]{13}$/, 'GSTIN must be 15 characters, starting with the 2-digit state code')
  .refine(isValidGstin, 'This GSTIN is not valid (check digit does not match). Please re-check it.');
const phone = trimmed(40).refine((v) => !phoneError(v), (v) => ({ message: phoneError(v) ?? 'Invalid phone' }));
const stateCode = z.string().regex(/^[0-9]{2}$/, 'State code must be 2 digits');

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const password = z.string().min(10, 'Password must be at least 10 characters').max(200);

export const signupSchema = z.object({ name: name(120).min(1, 'Name is required'), email, password, returnToken: z.boolean().optional() });
export const loginSchema = z.object({ email, password: z.string().min(1).max(200), returnToken: z.boolean().optional(),
  code: z.string().trim().max(20).optional() });   // second step: authenticator code or recovery code
export const accountNameSchema = z.object({ name: name(120).min(1, 'Name is required') }).strict();
export const emailChangeSchema = z.object({ newEmail: email, password: z.string().min(1).max(200), code: z.string().trim().max(20).optional() }).strict();
export const deleteAccountSchema = z.object({ password: z.string().min(1).max(200), code: z.string().trim().max(20).optional(), confirm: z.string().max(20) }).strict();
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: password });

export const orgCreateSchema = z.object({
  name: name(120).min(1, 'Business name is required'),
  legalName: name(200).optional().default(''),
  gstin: gstin.optional().nullable().or(z.literal('').transform(() => null)),
  stateCode: stateCode.optional().nullable().or(z.literal('').transform(() => null)),
  country: z.string().regex(/^[A-Z]{2}$/).optional().default('IN'),
  currency: z.string().regex(/^[A-Z]{3}$/).optional().default('INR'),
  address: trimmed(500).optional().default(''),
  phone: phone.optional().default(''),
  email: z.union([email, z.literal('')]).optional().default(''),
  fyStartMonth: z.number().int().min(1).max(12).optional().default(4),
  booksFrom: isoDate.optional(),
  aiEnabled: z.boolean().optional().default(false),
  logoImageId: uuid.nullable().optional(),
  upiId: z.string().trim().regex(/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,63}$/, 'UPI ID looks like name@bank').optional().nullable().or(z.literal('').transform(() => null)),
});
export const orgUpdateSchema = patchOf(orgCreateSchema);

// A GSTIN starts with the state code; when both are given they must agree.
const gstinMatchesState = (v) => !v.gstin || !v.stateCode || v.gstin.slice(0, 2) === v.stateCode;
const STATE_MISMATCH = { message: 'State does not match the GSTIN (its first two digits are the state code).', path: ['stateCode'] };
export const orgCreateChecked = orgCreateSchema.refine(gstinMatchesState, STATE_MISMATCH);

export const inviteSchema = z.object({ email, role: z.enum(['admin', 'accountant', 'cashier', 'viewer']) });
export const roleChangeSchema = z.object({ role: z.enum(['owner', 'admin', 'accountant', 'cashier', 'viewer']) });

export const groupSchema = z.object({ name: name(100).min(1), parentId: uuid });

export const ledgerSchema = z.object({
  name: name(120).min(1, 'Ledger name is required'),
  groupId: uuid,
  openingBalance: decimal.optional().default(0),   // + debit, - credit
  gstin: gstin.optional().nullable().or(z.literal('').transform(() => null)),
  stateCode: stateCode.optional().nullable().or(z.literal('').transform(() => null)),
  phone: phone.optional().default(''),
  email: z.union([email, z.literal('')]).optional().default(''),
  address: trimmed(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
});
export const ledgerUpdateSchema = patchOf(ledgerSchema);
export const ledgerCreateChecked = ledgerSchema.refine(gstinMatchesState, STATE_MISMATCH);

export const unitSchema = z.object({
  symbol: name(12).min(1), name: name(60).min(1), decimals: z.number().int().min(0).max(3).optional().default(0),
});

export const itemSchema = z.object({
  name: name(160).min(1, 'Item name is required'),
  sku: name(60).optional().default(''),
  unitId: uuid,
  hsnCode: z.string().trim().regex(/^[0-9]{0,8}$/, 'HSN/SAC is up to 8 digits').optional().default(''),
  gstRate: nonNeg('GST rate').optional().default(0),
  salePrice: nonNeg('Sale price').optional().default(0),
  purchasePrice: nonNeg('Purchase price').optional().default(0),
  reorderLevel: nonNeg('Reorder level').optional().default(0),
  openingQty: nonNeg('Opening quantity').optional().default(0),
  openingRate: nonNeg('Opening rate').optional().default(0),
  isActive: z.boolean().optional().default(true),
  imageId: uuid.nullable().optional(),
});
export const itemUpdateSchema = patchOf(itemSchema);

const itemLine = z.object({
  stockItemId: uuid,
  qty: decimal,
  rate: decimal.optional(),   // required for bills (checked in the voucher engine); adjustments default to cost
  discount: decimal.optional().default(0),
  gstRate: decimal.optional(),           // defaults to the item's rate
  description: trimmed(300).optional().default(''),
  direction: z.enum(['in', 'out']).optional(),   // stock adjustments only
});
const entryLine = z.object({
  ledgerId: uuid,
  debit: decimal.optional(),
  credit: decimal.optional(),
}).refine((e) => (e.debit != null) !== (e.credit != null), 'Each line needs either a debit or a credit amount');

export const voucherSchema = z.object({
  type: z.enum(['sales', 'purchase', 'receipt', 'payment', 'contra', 'journal', 'credit_note', 'debit_note', 'stock_adjustment']),
  date: isoDate,
  partyLedgerId: uuid.optional().nullable(),
  payMode: z.enum(['cash', 'upi']).optional(),   // sale with no customer: how it was paid (default cash)
  accountLedgerId: uuid.optional().nullable(),  // override Sales/Purchase ledger
  placeOfSupply: stateCode.optional().nullable(),
  reference: name(80).optional().default(''),
  narration: trimmed(1000).optional().default(''),
  roundOff: z.boolean().optional().default(true),
  items: z.array(itemLine).max(200).optional().default([]),
  entries: z.array(entryLine).max(200).optional().default([]),
  replacesVoucherId: uuid.optional().nullable(),   // correct a voucher: cancel it in the same transaction
});
export const cancelSchema = z.object({ reason: trimmed(300).min(1, 'A reason is required') });

export const dateRange = z.object({ from: isoDate.optional(), to: isoDate.optional() });

export const aiSummarySchema = z.object({
  period: z.enum(['today', 'week', 'month', 'fy']).optional().default('month'),
  language: z.enum(['en', 'hi', 'hinglish']).optional().default('en'),
  question: z.string().trim().max(500).optional().default(''),
}).strict();

export const reminderSchema = z.object({
  language: z.enum(['en', 'hi', 'hinglish']).optional().default('en'),
  channel: z.enum(['whatsapp', 'sms', 'email', 'copy']),
  message: z.string().trim().min(1).max(1000).optional(),
}).strict();
export const markReadSchema = z.object({ ids: z.array(z.number().int().positive()).max(500).optional(), all: z.boolean().optional() }).strict();
export const notifySettingsSchema = z.object({ notifyEmail: z.boolean() }).strict();
