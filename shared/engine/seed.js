// Default chart of accounts and units. Must stay identical to db/migrations/002_seed_function.sql
// (a test compares the two).
export const PRIMARY_GROUPS = [
  ['capital_account', 'Capital Account', 'equity', false],
  ['loans_liability', 'Loans (Liability)', 'liability', false],
  ['current_liabilities', 'Current Liabilities', 'liability', false],
  ['suspense', 'Suspense A/c', 'liability', false],
  ['fixed_assets', 'Fixed Assets', 'asset', false],
  ['investments', 'Investments', 'asset', false],
  ['current_assets', 'Current Assets', 'asset', false],
  ['sales_accounts', 'Sales Accounts', 'income', true],
  ['direct_incomes', 'Direct Incomes', 'income', true],
  ['indirect_incomes', 'Indirect Incomes', 'income', false],
  ['purchase_accounts', 'Purchase Accounts', 'expense', true],
  ['direct_expenses', 'Direct Expenses', 'expense', true],
  ['indirect_expenses', 'Indirect Expenses', 'expense', false],
];
export const SUB_GROUPS = [
  ['reserves_surplus', 'Reserves & Surplus', 'capital_account'],
  ['secured_loans', 'Secured Loans', 'loans_liability'],
  ['unsecured_loans', 'Unsecured Loans', 'loans_liability'],
  ['bank_od', 'Bank OD A/c', 'loans_liability'],
  ['duties_taxes', 'Duties & Taxes', 'current_liabilities'],
  ['provisions', 'Provisions', 'current_liabilities'],
  ['sundry_creditors', 'Sundry Creditors', 'current_liabilities'],
  ['bank_accounts', 'Bank Accounts', 'current_assets'],
  ['cash_in_hand', 'Cash-in-Hand', 'current_assets'],
  ['deposits', 'Deposits (Asset)', 'current_assets'],
  ['loans_advances', 'Loans & Advances (Asset)', 'current_assets'],
  ['stock_in_hand', 'Stock-in-Hand', 'current_assets'],
  ['sundry_debtors', 'Sundry Debtors', 'current_assets'],
];
export const SYSTEM_LEDGERS = [
  ['cash', 'Cash', 'cash_in_hand'],
  ['capital', 'Capital', 'capital_account'],
  ['sales', 'Sales', 'sales_accounts'],
  ['purchase', 'Purchase', 'purchase_accounts'],
  ['output_cgst', 'Output CGST', 'duties_taxes'],
  ['output_sgst', 'Output SGST', 'duties_taxes'],
  ['output_igst', 'Output IGST', 'duties_taxes'],
  ['input_cgst', 'Input CGST', 'duties_taxes'],
  ['input_sgst', 'Input SGST', 'duties_taxes'],
  ['input_igst', 'Input IGST', 'duties_taxes'],
  ['round_off', 'Round Off', 'indirect_expenses'],
  ['discount', 'Discount Allowed', 'indirect_expenses'],
  ['rent', 'Rent', 'indirect_expenses'],
  ['salary', 'Salary', 'indirect_expenses'],
  ['electricity', 'Electricity', 'indirect_expenses'],
];
export const UNITS = [
  ['pcs', 'Pieces', 0], ['kg', 'Kilogram', 3], ['g', 'Gram', 0], ['l', 'Litre', 3], ['ml', 'Millilitre', 0],
  ['box', 'Box', 0], ['pkt', 'Packet', 0], ['m', 'Metre', 2], ['doz', 'Dozen', 0],
];
