-- 025: a bill keeps the item name, HSN code and unit it was made with.
-- Before this, an old bill showed the item's CURRENT name, so renaming "Rice" to "Basmati Rice" changed every past
-- invoice. Now each line stores its own copy at the time of the sale or purchase.

alter table voucher_items add column item_name   text;
alter table voucher_items add column hsn_code    text;
alter table voucher_items add column unit_symbol text;

-- Fill the lines that already exist from the item's current details (the best that is known now).
-- voucher_items has forced row-level security, so the backfill switches it off for this one statement, then back on.
alter table voucher_items disable row level security;
alter table units disable row level security;
update voucher_items vi
   set item_name = si.name, hsn_code = si.hsn_code, unit_symbol = u.symbol
  from stock_items si join units u on u.id = si.unit_id
 where si.id = vi.stock_item_id and si.org_id = vi.org_id and vi.item_name is null;
set constraints all immediate;   -- run the deferred checks now; ALTER TABLE is refused while any are pending
alter table voucher_items enable row level security;
alter table voucher_items force row level security;
alter table units enable row level security;
alter table units force row level security;
