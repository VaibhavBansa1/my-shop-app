// Add a customer, supplier or stock item without leaving the bill screen (so nothing typed is lost).
// Used inside the choose-list of a Picker. The full forms (More, Customers and suppliers / Stock) stay for the details.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { nameError, numberError, phoneError } from '../../../shared/fields.js';
import { api } from '../lib/api.js';
import { useSession } from '../lib/session.js';
import { Button, Chips, ErrorNote, Field, T } from './ui.js';

const GST_RATES = [['0', '0%'], ['5', '5%'], ['12', '12%'], ['18', '18%'], ['28', '28%'], ['40', '40%']];

/** kind: 'sundry_debtors' (customer) or 'sundry_creditors' (supplier). onCreated(record) then the list closes. */
export function QuickParty({ kind, onCreated, onCancel }) {
  const s = useSession();
  const word = kind === 'sundry_debtors' ? 'customer' : 'supplier';
  const [f, setF] = useState({ name: '', phone: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const nameErr = f.name ? nameError(f.name, 'Name') : null;
  const phoneErr = phoneError(f.phone);

  async function save() {
    setBusy(true); setError(null);
    try {
      const groups = await api.get(`/orgs/${s.org.id}/groups`);
      const groupId = groups.groups.find((g) => g.code === kind).id;
      // Same state as the business unless you add a GSTIN later under More, Customers and suppliers.
      const rec = await api.post(`/orgs/${s.org.id}/ledgers`, { name: f.name.trim(), groupId, phone: f.phone, gstin: '', stateCode: s.org.stateCode ?? '' });
      await onCreated(rec);
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <View>
      <T bold style={{ marginBottom: 8 }}>{`Add a new ${word}`}</T>
      <ErrorNote error={error} />
      <Field label="Name" kind="single" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={120} error={nameErr} />
      <Field label="Phone (optional)" kind="phone" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} error={phoneErr} />
      <T muted small style={{ marginBottom: 10 }}>{`GSTIN and address can be added later under More, Customers and suppliers. The ${word} is taken as being in your state.`}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={`Save ${word}`} onPress={save} busy={busy} disabled={!f.name.trim() || !!nameErr || !!phoneErr} style={{ flex: 1 }} />
        <Button kind="secondary" title="Back" onPress={onCancel} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** A new stock item with just the basics; onCreated(record). Opening stock is not asked here (the bill itself adds stock). */
export function QuickItem({ onCreated, onCancel }) {
  const s = useSession();
  const [units, setUnits] = useState(null);
  const [f, setF] = useState({ name: '', gstRate: '5', salePrice: '', purchasePrice: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get(`/orgs/${s.org.id}/units`).then((r) => setUnits(r.units)).catch(setError); }, [s.org.id]);
  const unitId = units?.find((u) => u.symbol === 'pcs')?.id ?? units?.[0]?.id;
  const err = {
    name: f.name ? nameError(f.name, 'Item name', 160) : null,
    sale: numberError(f.salePrice, 'Sale price'), buy: numberError(f.purchasePrice, 'Purchase price'),
  };

  async function save() {
    setBusy(true); setError(null);
    const num = (v) => (v === '' ? '0' : v);
    try {
      const rec = await api.post(`/orgs/${s.org.id}/items`, { name: f.name.trim(), unitId, gstRate: f.gstRate, salePrice: num(f.salePrice),
        purchasePrice: num(f.purchasePrice), reorderLevel: '0', openingQty: '0', openingRate: '0' });
      await onCreated(rec);
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <View>
      <T bold style={{ marginBottom: 8 }}>Add a new item</T>
      <ErrorNote error={error} />
      <Field label="Item name" kind="single" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={160} error={err.name} />
      <T muted small style={{ marginBottom: 4 }}>GST rate</T>
      <Chips options={GST_RATES} value={f.gstRate} onChange={(v) => setF({ ...f, gstRate: v })} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field style={{ flex: 1 }} label="Sale price" hint="Before GST" kind="decimal" value={f.salePrice} onChangeText={(v) => setF({ ...f, salePrice: v })} error={err.sale} />
        <Field style={{ flex: 1 }} label="Purchase price" kind="decimal" value={f.purchasePrice} onChangeText={(v) => setF({ ...f, purchasePrice: v })} error={err.buy} />
      </View>
      <T muted small style={{ marginBottom: 10 }}>Unit is pieces. HSN code, photo and the rest can be added later under Stock.</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Save item" onPress={save} busy={busy} disabled={!units || !unitId || !f.name.trim() || Object.values(err).some(Boolean)} style={{ flex: 1 }} />
        <Button kind="secondary" title="Back" onPress={onCancel} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
