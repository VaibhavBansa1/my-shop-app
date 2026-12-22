# Manual testing checklist

Automated tests cover the rules (`npm test`, `npm run smoke`, `cd mobile && npm test`). This list is
for things a person should check by hand. Tick them off and note anything odd at the bottom.

## Owner: please check / decide
These need your judgement; the code works either way.

- [ ] **Brand name and package id.** The app is called "My Shop" with Android package `in.lintlab.myshop`
      (`mobile/app.json`). Once published to the Play Store the package id can never change. Confirm it.
- [ ] **Server address for release builds.** Set `extra.apiUrl` in `mobile/app.json` to your real https domain.
- [ ] **Sign-up is open to everyone.** Anyone can create an account and a business. If you want an invite-only
      beta, say so (easy switch).
- [ ] **Sign-up tells people if an email already has an account.** Friendly, but lets someone test which
      emails are registered. Keep, or change to a neutral message?
- [ ] **OCR stays on our own servers** (no Google Cloud/OpenAI). Better privacy, lower accuracy on bad photos.
      If you want a paid cloud reader for hard invoices, that is a business decision (cost + data agreement).
- [ ] **Hosting.** Pick where to run it (any Node host + managed Postgres with backups). See README → Deploying.
- [ ] **Legal pages.** A public product needs Terms of Service and a Privacy Policy (not written by me).

## Website
1. Sign up, create a business with your real GSTIN. A wrong check digit must be refused.
2. Parties & ledgers → set the **Capital** opening balance (Credit) so the balance sheet has no
   "Difference in opening balances".
3. Stock → add 3 items with opening stock. Check the stock numbers.
4. New sale (cash) → check CGST/SGST split and round-off → Print / PDF looks right on paper/A4.
5. New sale to a customer from another state → IGST only.
6. Receipt from that customer → Reports → Receivables drops by that amount.
7. Payment for rent → Profit & Loss shows Rent under indirect expenses.
8. Open a sale → **Correct…** → change a quantity → save → the old bill shows Cancelled ("replaced by …"),
   stock and reports reflect only the new one.
9. Cancel a voucher with a reason → it disappears from reports, still visible (struck out) in the list.
10. **Scan invoice:** New purchase → Scan invoice → photograph a real supplier bill.
   Check supplier, invoice no., date, items, totals; create the supplier; save; compare with the paper bill.
11. Team → invite a second email as **Cashier** → open the link in another browser → sign up with that
    email → confirm the cashier cannot see Purchase, cannot cancel, cannot see Team.
12. Try opening the first business's URL while signed in as a user who is not a member → "not found".
13. Forgot password → with no email provider configured the link appears in the server log (dev);
    in production set RESEND_API_KEY/EMAIL_FROM.
14. Reports → Download CSV → opens in Excel/Sheets with ₹ and names correct; a customer named
    `=1+1` shows as text, not 2.
15. On a phone browser: menu → Add to Home screen → opens full screen with the ₹ icon.
16. Phone browser: everything usable, bottom tab bar, no sideways scrolling, dark mode readable.

## Email and AI (on your PC)
1. `docker compose up -d` (starts Mailpit). In `.env.local`: `EMAIL_PROVIDER=smtp`, `SMTP_HOST=localhost`, `SMTP_PORT=1025`.
2. Sign up a new account → open http://localhost:8025 → click "Confirm email" → you can now create a business.
3. Invite someone → the invitation appears in Mailpit. Forgot password → reset email appears in Mailpit.
4. Ollama: `ollama pull llama3.2`, set `AI_PROVIDER=ollama`, `AI_MODEL=llama3.2`, restart → Settings → turn on AI →
   Home → ✨ Shop summary in English, then Hindi, then ask a question. Check the numbers against Reports.
5. Try LM Studio and Groq the same way (see docs/AI.md). With Groq, confirm the note says names were not shared.
6. Stop Ollama and press Summarise → a clear "Could not reach the AI server" message.

## Import, stock count, multiple firms
1. Stock → Import CSV → Download template → fill 10 items in Excel → save as CSV → choose file → preview →
   fix any rows it reports → Import. Repeat for customers & suppliers.
2. Stock → Count stock → enter real counted quantities for a few items → Save → stock and P&L (closing stock)
   change accordingly; the adjustment appears in Vouchers as ADJ/…
3. With one business: sign out and in → you land directly in it.
4. Create a second business → "Your businesses" shows both with today's/month's sales and totals; the books,
   numbering and items of the two are completely separate.

## Notifications and reminders
1. As owner, invite a cashier; when they join, 🔔 shows "… joined as cashier".
2. As the cashier, make a sale that takes an item to its reorder level → accountants/owner see "Low stock".
3. As an accountant, cancel a bill → owner and admins see "… cancelled by …" with the reason.
4. Settings → Notifications → email me the daily summary; run `npm run notify:daily` the next day (or after
   entering a voucher dated yesterday) → notification + email (Mailpit).
5. Settings → UPI ID. Reports → Receivables → Remind → Hindi → WhatsApp opens with the customer's number
   and text; "Last reminded … by whatsapp" appears. Try the 4th reminder the same day → refused.
6. Phone: More shows a badge with the unread count; customer ledger → Send payment reminder → WhatsApp.

## Android app: offline mode (default)
1. Fresh install → asks for your name only → create a business (try with a GSTIN and without).
2. Turn on **airplane mode** and keep it on for this whole list.
3. Stock → + New item with opening quantity → Sell → cash bill with 2 items → total is right → Share PDF.
4. Open that bill → Correct this bill → original shows cancelled. Stock count goes down only once.
5. Money in / Money out → appear in Vouchers. Customers & suppliers → add one → ledger statement.
6. Reports: Profit & loss, GST, dues and stock show the same figures you expect from steps 3 to 5.
7. Close the app fully and reopen → everything is still there.
8. More → Backup & restore → Save backup, and keep the file. Then, on a second phone (or after clearing app data), open Switch business → Restore from a backup file. The restored business shows the same numbers.
9. More → App lock → set a PIN → close and reopen → asks for the PIN; 5 wrong tries make it wait.
9a. More → App lock → "Use fingerprint or phone screen lock" → confirm with your finger → close and reopen: the phone's fingerprint prompt opens by itself; the button below it asks again after a cancel. On a real phone try both a fingerprint and the phone's PIN/pattern. If an app PIN was set before, it still works, and a "Unlock with fingerprint" button appears above the PIN box when the phone has a fingerprint. Also check: on a phone with no screen lock the first button is greyed with a reason; removing the phone's screen lock afterwards opens the app instead of locking you out.
9b. Home: New sale, New purchase, Receipt, Expense, Scan bill, Customers & suppliers, Reports all open the right screen; at the largest phone text size the buttons stack one per row and the numbers stay readable. On New sale and New purchase the Total and Save stay at the bottom while you add many items, and the keyboard does not hide the Save button.
10. Scan bill (installed app, not Expo Go) → text is read on the phone → draft → save.
11. Reminders / item photo / AI summary show a plain "needs a server" message, no crash.
12. More → Server (optional) → "Work on this phone" is the default; nothing asks for a server.

## Android app (server mode)
1. Build: `cd mobile && npx expo run:android` (or EAS preview APK). Set Server to your PC's address.
2. Sign in with the website account → pick the business → Home numbers match the website.
3. Sell → cash bill with 2 items → total matches what the website shows for the same items → Share PDF
   to WhatsApp → the PDF opens and looks right.
4. Open that bill → **Correct this bill** → change quantity → save → the original shows cancelled.
5. Stock → + New item → appears in the list and in Sell.
6. Money in / Money out → appear in Vouchers and on the website.
7. Scan bill → **Read on phone** (development build) and **Read on server** → both give a
   sensible draft → save → compare with the paper bill.
8. Turn on airplane mode → actions show a clear "could not reach the server" message, no crash.
9. Sign out → reopen app → asks to sign in. Sign in as the cashier → no purchase/scan options.
10. Rotate/large font sizes (Android accessibility settings) → text still fits.

## Security checks (round 2 fixes, on a real browser/phone)
- [ ] Open `/login?next=/%09/example.com`, sign in: you must land on your businesses, **not** example.com.
- [ ] With email set up: invite a new address, sign up with it **without** clicking the confirmation link,
      open the invitation: it must ask you to confirm your email first.
- [ ] Without email set up: creating an invitation shows the "send it only to that person" note.
- [ ] As a cashier: a receipt with an extra expense line, a sales bill with a changed GST %, and a new customer
      with an opening balance are all refused with a clear message.
- [ ] After bills exist, Settings refuses to change the financial-year start month.
- [ ] Behind your real proxy: set `TRUST_PROXY=1` (and `TRUSTED_PROXY_HOPS` if there are two proxies). Check
      "Where am I signed in?" shows your real IP, not the proxy's.
- [ ] An item photo older than a day is still shown after `npm run db:cleanup` (F-22).

## Notes / problems found
(write here)

## Input checks and the Server screen (added after the first phone test)
1. Create a business: type letters in Phone (they are dropped), then `123` (red message: too short), then `98765432101234567` (too long), then a valid 10 digit number (message goes, Create works).
2. Add a customer and a stock item: try a sale price with three decimals, a Date of `2026-02-30`, an HSN of `12` (each shows a message and Save stays off).
3. More ? Server (optional): type `https://your-domain` and tap "Use this server instead of the phone": it must say the server did not answer and stay on this phone.
4. Welcome ? "I already have a My Shop server � sign in instead", then "Work on this phone instead (no server)": your books come back, nothing lost.

## Scan an invoice with no internet
1. Turn on airplane mode. Home, Scan bill, Choose photo, pick a clear photo of a printed GST invoice.
2. Expected: "Read on this phone", the invoice number and date filled in, item lines listed. If the lines look wrong, the screen shows what the phone read. Check every line before saving.

## Renaming an item does not change old bills
1. Make a sale of an item (for example Rice). Open Stock, rename the item to Rice Premium and save.
2. Open that old sale in Vouchers: the line must still say Rice. A new sale of the item must say Rice Premium.

## New purchase by hand (no photo)
1. Add a supplier (More, Customers and suppliers, Suppliers, Add).
2. Home, New purchase: choose the supplier, type a bill number, choose an item, quantity 10, rate 80 (GST 5%).
3. Expected: total 840.00, Save purchase opens the voucher PUR/..., Reports show You owe 840, GST input credit 40, Stock goes up by 10.
4. Do the same with airplane mode on.

## Scanning works in the installed (release) app
The installed app shrinks its code. Always test Scan bill in an installed build too, not only in the development build: a release build once could not start the reader at all (fixed by the keep rules in mobile/plugins/mlkit-bundled.js).

## Delete a business (More, Business and settings)
1. Create a business named Test Shop. More, Delete this business.
2. Expected: a red warning that everything in it will be gone, a Save a backup file button, and a name box. The delete button stays off until the name is typed exactly.
3. Delete it. Expected: you land on another business (or the list of businesses, or the first-start screen if none is left). Other businesses are untouched, also after closing and reopening the app.

## Add a customer, supplier or item while making a bill (New sale, New purchase)
1. On New sale, tap the Customer box. Expected: it says Choose a customer, or leave for a cash sale, with a small arrow, and the list has a + Add a new customer button.
2. Add one with just a name. Expected: you come back to the bill with that customer chosen, and nothing you typed is lost.
3. Tap the item box, + Add a new item, type a name, pick the GST rate and a price, save. Expected: the item is chosen on that line with its price filled in.
4. Repeat on New purchase with a supplier and an item.

## Easy to read and use (large text, TalkBack)
Done on the emulator only (normal and largest text). Still to check on a real phone and with TalkBack on:
1. Settings, Display, Font size and Display size: set both to the largest. Open Home, New sale, Stock, More. Expected: nothing is cut off or overlapping. Qty, Rate and Disc. sit one above the other, and the Sale, Receipt and Expense buttons sit one above the other. Tab names stay on one line.
2. Turn TalkBack on. On New sale, swipe through the screen. Expected: each box is read with its name ("Qty"), each list row as one item ("Test Widget, ... in stock"), the Remove button says which item, and the totals read as "Total: amount".
3. Type a bad number in Qty. Expected: the box gets a thick red outline and the message starts with a warning sign, so it is clear without seeing colour.
4. Try the app outdoors in bright light and in the phone's dark mode. Expected: all small grey text is still readable and button edges are visible.

## Appearance (More, Appearance)
1. Choose Dark, then High contrast, then Light: the whole app changes at once, no restart. Close the app fully and reopen: the choice is kept.
2. Same as phone (the starting choice) follows the phone's light/dark setting.
3. In High contrast every button and box has a black outline and text is black on white. Check New sale, the date chooser, Stock and More.
4. Share a bill as PDF while Dark is on: the PDF is white with dark text.

## Website and phone look the same
1. Open the website (Settings → Appearance) and the phone (More → Appearance). Both offer Same as phone, Light, Dark, High contrast. Pick each on both; compare Home, New sale, New purchase, Vouchers, Stock, Settings.
2. Action names match: New sale, New purchase, Money in, Money out, Scan bill, Customers & suppliers. Filter chips read All, Sales, Purchases, Receipts, Payments.
3. Type `.5` as a quantity and `5.` as a rate: Save works. Type a discount bigger than quantity × rate: a message says why.

## Website matches the phone: Money in, empty lines, accounts (round 2)
1. Website, New receipt (Money in): "Received from" lists customers, suppliers and expense accounts, not Sales, Purchase or tax accounts. "Into" already shows Cash. Check Money out the same way.
2. Website, New sale: add an extra item line and leave it empty. Save works and the empty line is ignored. With nothing chosen at all, a message asks for at least one item.
3. Phone, New sale: type `0.5` as the quantity of a whole-number item. The message shows and Save bill is grey. Fix the number and Save turns on.
4. Website at phone width: Customers & suppliers and an open sale's item list are rows, not a table you scroll sideways. Customers & suppliers opens on customers and suppliers only; "All accounts" shows the rest. On a wide screen both stay tables, and Print / PDF of a bill still shows the full table.

## Phone fixes round 3
1. Share a bill as PDF from Sell, then another bill: the file names are the bill numbers (for example INV-26-27-2.pdf), and both share fine. Share the same bill twice: still fine.
2. Phone, Money in: "Received from" lists customers only. Tap "Other money in (capital, loan, refund)…": Capital, loans, rent and the rest appear, customers still first. Money out opens on suppliers and expenses with an "Other accounts…" button. The website does the same.
3. New sale: type 0.5 as the quantity of a whole-number item. The message shows, Save bill is grey and the Total shows a dash, not the old amount. Same on the website.

## Cash or UPI on a sale
1. Phone, Sell: leave Customer blank. Two buttons, Cash and UPI, show with Cash chosen. Choose a customer and the buttons go away.
2. Save one bill on Cash and one on UPI. Home, Cash & bank, goes up by both. More, Reports, Trial balance: Cash has the cash bill, Bank (UPI) has the UPI bill.
3. Open the UPI bill: it says "Paid by: UPI". Share it as PDF: same line. Correct this bill: UPI is still chosen. Cancel it: Bank (UPI) goes back down.
4. Website, New sale: same buttons under Customer; the sale page shows "Paid by: UPI".
5. A business made before this change has no bank ledger. The first UPI sale makes "Bank (UPI)" by itself; nothing to set up.
