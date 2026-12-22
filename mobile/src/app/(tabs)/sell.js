// New sale (also used for purchase via ?type=purchase from the scan screen's "edit" path).
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { computeInvoice } from '../../../../shared/gst.js';
import { toMilli, toPaise } from '../../../../shared/money.js';
import { api, newIdempotencyKey } from '../../lib/api.js';
import { useLoad, useSession } from '../../lib/session.js';
import { money, today, unitLabel } from '../../lib/format.js';
import { Button, Card, Chips, ErrorNote, Field, Loading, Note, Picker, BillFooter, Screen, T, Totals, useTheme, Cols } from '../../components/ui.js';
import { numberError, discountError, lineError } from '../../../../shared/fields.js';
import { QuickItem, QuickParty } from '../../components/QuickCreate.js';

const blankLine = () => ({ stockItemId: null, qty: '1', rate: '', discount: '' });

/** Exact preview with the same integer GST maths the server uses (shared/gst.js). */
function preview(lines, itemMap, gstOn, interState) {
  try {
    const valid = lines.filter((l) => l.stockItemId && Number(l.qty) > 0 && l.rate !== '');
    if (!valid.length) return null;
    return computeInvoice(valid.map((l) => ({
      qtyMilli: toMilli(l.qty), ratePaise: toPaise(l.rate), discountPaise: toPaise(l.discount || 0),
      gstRateBp: gstOn ? toPaise(itemMap.get(l.stockItemId)?.gstRate ?? 0) : 0,
    })), { interState });
  } catch { return null; }
}

export default function Sell() {
  const s = useSession();
  const t = useTheme();
  const org = s.org;
  const masters = useLoad(async () => {
    const [l, i] = await Promise.all([api.get(`/orgs/${org.id}/ledgers`, { group: 'sundry_debtors' }), api.get(`/orgs/${org.id}/items`)]);
    return { customers: l.ledgers.filter((x) => x.isActive), items: i.items.filter((x) => x.isActive) };
  }, [org.id]);
  const [party, setParty] = useState(null);
  const [payMode, setPayMode] = useState('cash');   // only used while the customer is blank
  const [lines, setLines] = useState([blankLine()]);
  // Same key for retries of this Save; a new key after a successful save (no duplicate bills).
  const [idemKey, setIdemKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Correction mode (?from=<voucherId>): prefill; saving cancels the original in the same transaction.
  const { from } = useLocalSearchParams();
  const [original, setOriginal] = useState(null);
  useEffect(() => {
    if (!from) { setOriginal(null); return; }
    api.get(`/orgs/${org.id}/vouchers/${from}`).then((v) => {
      if (v.type !== 'sales' || v.status !== 'posted') return;
      setOriginal(v);
      setParty(v.paidBy ? null : v.partyLedgerId);
      setPayMode(v.paidBy === 'upi' ? 'upi' : 'cash');
      setLines(v.items.map((i) => ({ stockItemId: i.stockItemId, qty: String(i.qty), rate: String(i.rate), discount: i.discount ? String(i.discount) : '' })));
    }).catch(setError);
  }, [from, org.id]);

  const itemMap = useMemo(() => new Map((masters.data?.items ?? []).map((i) => [i.id, i])), [masters.data]);
  const customer = masters.data?.customers.find((c) => c.id === party);
  const gstOn = Boolean(org.gstin);
  const pos = customer?.stateCode || org.stateCode;
  const interState = gstOn && Boolean(org.stateCode && pos && org.stateCode !== pos);
  const inv = preview(lines, itemMap, gstOn, interState);
  // Save stays grey while any line shows a message, so a bad number can never be tapped through.
  const badLine = lines.some((l) => lineError(l, itemMap.get(l.stockItemId)));

  const setLine = (i, k, v) => setLines(lines.map((l, j) => {
    if (j !== i) return l;
    const n = { ...l, [k]: v };
    if (k === 'stockItemId') n.rate = String(itemMap.get(v)?.salePrice ?? '');
    return n;
  }));

  // Add a customer or an item right here, keeping everything typed so far.
  const addCustomer = s.can('party.create') ? { label: '+ Add a new customer', render: ({ back, done }) => (
    <QuickParty kind="sundry_debtors" onCancel={back} onCreated={async (rec) => { await masters.reload(); setParty(rec.id); done(); }} />) } : undefined;
  const addItem = (i) => (s.can('masters.write') ? { label: '+ Add a new item', render: ({ back, done }) => (
    <QuickItem onCancel={back} onCreated={async (rec) => {
      await masters.reload();
      setLines((prev) => prev.map((l, j) => (j === i ? { ...l, stockItemId: rec.id, rate: String(rec.salePrice ?? '') } : l)));
      done();
    }} />) } : undefined);

  async function save() {
    setBusy(true); setError(null);
    try {
      const v = await api.post(`/orgs/${org.id}/vouchers`, {
        type: 'sales', date: original?.date ?? today(), partyLedgerId: party, ...(party ? {} : { payMode }), ...(original ? { replacesVoucherId: original.id } : {}),
        items: lines.filter((l) => l.stockItemId).map((l) => ({ stockItemId: l.stockItemId, qty: l.qty, rate: l.rate || '0', discount: l.discount || '0' })),
      }, { 'idempotency-key': idemKey });
      setLines([blankLine()]); setParty(null); setPayMode('cash'); setOriginal(null); setBusy(false);
      setIdemKey(newIdempotencyKey());
      router.setParams({ from: undefined });
      router.push(`/voucher/${v.id}`);
    } catch (e) { setError(e); setBusy(false); }
  }

  if (!masters.data) return <Screen>{masters.loading ? <Loading /> : <ErrorNote error={masters.error} />}</Screen>;
  const itemOptions = masters.data.items.map((i) => ({ value: i.id, label: i.name, sub: `${i.stockQty ?? 0} ${unitLabel(i.stockQty ?? 0, i.unitSymbol)} in stock · ${money(i.salePrice)}` }));
  return (
    <Screen>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <ErrorNote error={error} />
        {original && <Note kind="warn">Correcting {original.label}. Saving creates a new bill and cancels the original (kept on record as replaced).</Note>}
        <Card>
          <Picker label="Customer" value={party} onChange={setParty} placeholder="Choose a customer, or leave for a cash sale" clearLabel="Cash sale" allowClear create={addCustomer}
            options={masters.data.customers.map((c) => ({ value: c.id, label: c.name, sub: c.phone || c.gstin || '' }))} />
          {!party && (
            <View style={{ marginTop: 10 }}>
              <T muted small style={{ marginBottom: 6 }}>Paid by</T>
              <Chips options={[['cash', 'Cash'], ['upi', 'UPI']]} value={payMode} onChange={setPayMode} />
            </View>
          )}
          {gstOn && <T muted small>{interState ? 'Other state: IGST' : 'Same state: CGST + SGST'}</T>}
        </Card>
        {lines.map((l, i) => {
          const it = itemMap.get(l.stockItemId);
          return (
            <Card key={i}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                <T h2>Item {i + 1}</T>
                {lines.length > 1 && <Button kind="danger" small title="Remove this item" accessibilityLabel={`Remove item ${i + 1}`} onPress={() => setLines(lines.filter((_, j) => j !== i))} />}
              </View>
              <Picker a11yLabel={`Item ${i + 1}`} value={l.stockItemId} onChange={(v) => setLine(i, 'stockItemId', v)} options={itemOptions} create={addItem(i)} placeholder="Choose item…" />
              <Cols>
                <Field style={{ flex: 1 }} label={`Qty${it ? ` (${it.unitSymbol})` : ''}`} kind="decimal" value={l.qty} onChangeText={(v) => setLine(i, 'qty', v)} error={numberError(l.qty, 'Quantity', { places: it?.unitDecimals ?? 3, maxInt: 7 })} />
                <Field style={{ flex: 1 }} label="Rate ₹" placeholder="0.00" kind="decimal" value={l.rate} onChangeText={(v) => setLine(i, 'rate', v)} error={numberError(l.rate, 'Rate')} />
                <Field style={{ flex: 1 }} label="Disc. ₹" kind="decimal" value={l.discount} onChangeText={(v) => setLine(i, 'discount', v)} error={numberError(l.discount, 'Discount') ?? discountError(l.qty, l.rate, l.discount)} placeholder="0" />
              </Cols>
              {it && gstOn && <T muted small>GST {it.gstRate}%</T>}
            </Card>
          );
        })}
        <Button kind="secondary" icon="add" title="Add another item" onPress={() => setLines([...lines, blankLine()])} style={{ marginBottom: 12 }} />
        {inv && !badLine && (
          <Card>
            <Totals lines={[
              ['Taxable value', money(inv.taxable / 100)],
              ...(gstOn ? (interState ? [['IGST', money(inv.igst / 100)]] : [['CGST', money(inv.cgst / 100)], ['SGST', money(inv.sgst / 100)]]) : []),
              ['Round off', money(inv.roundOff / 100)],
            ]} />
          </Card>
        )}
      </ScrollView>
      {/* Total and Save stay on screen however many items there are. */}
      <BillFooter total={inv && !badLine ? money(inv.total / 100) : null}>
        <Button title="Save bill" icon="checkmark-circle" onPress={save} busy={busy} disabled={!inv || badLine} />
      </BillFooter>
    </Screen>
  );
}
