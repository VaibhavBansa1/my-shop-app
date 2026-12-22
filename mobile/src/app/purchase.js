// Enter a supplier's purchase bill by hand (no photo needed). Same maths and checks as New sale.
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { computeInvoice } from '../../../shared/gst.js';
import { toMilli, toPaise } from '../../../shared/money.js';
import { api, newIdempotencyKey } from '../lib/api.js';
import { useLoad, useSession } from '../lib/session.js';
import { money, today, unitLabel } from '../lib/format.js';
import { Button, Card, DateField, ErrorNote, Field, Loading, Note, Picker, BillFooter, Screen, T, Totals, Cols } from '../components/ui.js';
import { dateError, numberError, discountError, lineError } from '../../../shared/fields.js';
import { QuickItem, QuickParty } from '../components/QuickCreate.js';

const blankLine = () => ({ stockItemId: null, qty: '1', rate: '', discount: '' });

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

export default function Purchase() {
  const s = useSession();
  const org = s.org;
  const masters = useLoad(async () => {
    const [l, i] = await Promise.all([api.get(`/orgs/${org.id}/ledgers`, { group: 'sundry_creditors' }), api.get(`/orgs/${org.id}/items`)]);
    return { suppliers: l.ledgers.filter((x) => x.isActive), items: i.items.filter((x) => x.isActive) };
  }, [org.id]);
  const [party, setParty] = useState(null);
  const [head, setHead] = useState({ date: today(), reference: '' });
  const [lines, setLines] = useState([blankLine()]);
  const [idemKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const itemMap = useMemo(() => new Map((masters.data?.items ?? []).map((i) => [i.id, i])), [masters.data]);
  const supplier = masters.data?.suppliers.find((c) => c.id === party);
  const gstOn = Boolean(org.gstin);
  const pos = supplier?.stateCode || org.stateCode;
  const interState = gstOn && Boolean(org.stateCode && pos && org.stateCode !== pos);
  const inv = preview(lines, itemMap, gstOn, interState);
  // Save stays grey while any line shows a message, so a bad number can never be tapped through.
  const badLine = lines.some((l) => lineError(l, itemMap.get(l.stockItemId)));

  const setLine = (i, k, v) => setLines(lines.map((l, j) => {
    if (j !== i) return l;
    const n = { ...l, [k]: v };
    if (k === 'stockItemId') n.rate = String(itemMap.get(v)?.purchasePrice ?? '');
    return n;
  }));

  // Add a supplier or an item right here, keeping everything typed so far.
  const addSupplier = s.can('party.create') ? { label: '+ Add a new supplier', render: ({ back, done }) => (
    <QuickParty kind="sundry_creditors" onCancel={back} onCreated={async (rec) => { await masters.reload(); setParty(rec.id); done(); }} />) } : undefined;
  const addItem = (i) => (s.can('masters.write') ? { label: '+ Add a new item', render: ({ back, done }) => (
    <QuickItem onCancel={back} onCreated={async (rec) => {
      await masters.reload();
      setLines((prev) => prev.map((l, j) => (j === i ? { ...l, stockItemId: rec.id, rate: String(rec.purchasePrice ?? '') } : l)));
      done();
    }} />) } : undefined);

  async function save() {
    setBusy(true); setError(null);
    try {
      const v = await api.post(`/orgs/${org.id}/vouchers`, {
        type: 'purchase', date: head.date, partyLedgerId: party, reference: head.reference.trim().slice(0, 80),
        items: lines.filter((l) => l.stockItemId).map((l) => ({ stockItemId: l.stockItemId, qty: l.qty, rate: l.rate || '0', discount: l.discount || '0' })),
      }, { 'idempotency-key': idemKey });
      router.replace(`/voucher/${v.id}`);
    } catch (e) { setError(e); setBusy(false); }
  }

  if (!s.can('voucher.create.purchase')) return <Screen><Note>Your role cannot record purchases.</Note></Screen>;
  if (!masters.data) return <Screen>{masters.loading ? <Loading /> : <ErrorNote error={masters.error} />}</Screen>;
  const itemOptions = masters.data.items.map((i) => ({ value: i.id, label: i.name, sub: `${i.stockQty ?? 0} ${unitLabel(i.stockQty ?? 0, i.unitSymbol)} in stock · buy ${money(i.purchasePrice)}` }));
  const badDate = head.date ? dateError(head.date) : 'Enter the bill date.';
  return (
    <Screen>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <ErrorNote error={error} />
        <Card>
          <Picker label="Supplier" value={party} onChange={setParty} placeholder="Choose a supplier, or leave for a cash purchase" clearLabel="Cash purchase (no supplier)" allowClear create={addSupplier}
            options={masters.data.suppliers.map((c) => ({ value: c.id, label: c.name, sub: c.phone || c.gstin || '' }))} />
          {gstOn && <T muted small>{interState ? 'Other state: IGST' : 'Same state: CGST + SGST'}</T>}
        </Card>
        <Card>
          <Field label="Supplier's bill number" kind="single" value={head.reference} onChangeText={(v) => setHead({ ...head, reference: v })} maxLength={80} />
          <DateField label="Bill date" value={head.date} onChange={(v) => setHead({ ...head, date: v })} error={badDate} />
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
        <Button title="Save purchase" icon="checkmark-circle" onPress={save} busy={busy} disabled={!inv || Boolean(badDate) || badLine} />
      </BillFooter>
    </Screen>
  );
}