// Which accounts the Money in / Money out screens offer, the same on the website and the phone.
export const CASH_BANK = ['cash_in_hand', 'bank_accounts', 'bank_od'];
// Sales, purchase and tax accounts are never picked by hand here: bills post to them.
export const HIDDEN_FOR_MONEY = ['sales_accounts', 'purchase_accounts', 'duties_taxes'];
// The usual choice: customers for money in; suppliers and expenses for money out.
const USUAL = { receipt: ['sundry_debtors'], payment: ['sundry_creditors', 'indirect_expenses', 'direct_expenses'] };

/**
 * Accounts to offer for "Received from" / "Paid to". By default only the usual ones; with `showOther` every account that
 * can be picked by hand (capital, loans, refunds, rent...), the usual ones still first.
 */
export function moneyParties(type, ledgers, showOther = false) {
  const usual = USUAL[type === 'payment' ? 'payment' : 'receipt'];
  const pickable = ledgers.filter((l) => !CASH_BANK.includes(l.groupCode) && !HIDDEN_FOR_MONEY.includes(l.groupCode));
  const first = (l) => (usual.includes(l.groupCode) ? 0 : 1);
  return pickable.filter((l) => showOther || usual.includes(l.groupCode))
    .sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name));
}
