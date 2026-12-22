import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { File } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import { getBackend } from '../data/index.js';
import { STATE_LIST } from '../../../shared/states.js';
import { isValidGstin } from '../../../shared/gstin.js';
import { emailError, nameError, numberError, phoneError } from '../../../shared/fields.js';
import { api } from '../lib/api.js';
import { useSession } from '../lib/session.js';
import { ROLE_LABEL, money } from '../lib/format.js';
import { Button, Card, ErrorNote, Field, Note, Picker, Row, Rows, Screen, T } from '../components/ui.js';

export default function Orgs() {
  const s = useSession();
  const [creating, setCreating] = useState(s.orgs.length === 0);
  const [f, setF] = useState({ name: '', gstin: '', stateCode: '23', address: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [resent, setResent] = useState(false);
  const set = (k) => (v) => setF(k === 'gstin' && /^[0-9]{2}/.test(v.trim()) ? { ...f, gstin: v, stateCode: v.trim().slice(0, 2) } : { ...f, [k]: v });
  const gstinBad = f.gstin.trim() && !isValidGstin(f.gstin.trim().toUpperCase());
  const nameErr = f.name ? nameError(f.name, 'Business name') : null;
  const phoneErr = phoneError(f.phone);
  const formBad = !f.name.trim() || nameErr || phoneErr || gstinBad;

  async function open(id) { await s.selectOrg(id); router.replace('/home'); }
  // Several businesses: show today's sales for each.
  const [overview, setOverview] = useState({});
  useEffect(() => {
    if (s.orgs.length < 2) return;
    Promise.all(s.orgs.map((o) => api.get(`/orgs/${o.id}/reports/dashboard`).then((d) => [o.id, d]).catch(() => [o.id, null])))
      .then((p) => setOverview(Object.fromEntries(p)));
  }, [s.orgs]);
  async function restoreFile() {
    setError(null);
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*', '*/*'], copyToCacheDirectory: true });
      if (r.canceled) return;
      const org = await getBackend().restore(await new File(r.assets[0].uri).text());
      await s.refresh();
      await open(org.id);
    } catch (e) { setError(e); }
  }
  async function create() {
    setBusy(true); setError(null);
    try {
      const org = await api.post('/orgs', { ...f, name: f.name.trim(), gstin: f.gstin.trim().toUpperCase() });
      await s.refresh();
      await open(org.id);
    } catch (e) { setError(e); setBusy(false); }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        {s.user && !s.user.emailVerified && s.verification !== 'off' && (
          <Card>
            <T bold>Please confirm your email address.</T>
            <T muted small style={{ marginVertical: 6 }}>Open the link we emailed you, then come back and pull to refresh.{s.verification === 'required' ? ' You need this before creating or joining a business.' : ''}</T>
            {resent ? <Note kind="ok">Sent again. Check your inbox and spam folder.</Note>
              : <Button small kind="secondary" title="Send the link again" onPress={async () => { try { await api.post('/auth/verify-email/request'); setResent(true); } catch (e) { setError(e); } }} />}
            <Button small kind="secondary" title="I have confirmed it" onPress={() => s.refresh()} style={{ marginTop: 8 }} />
          </Card>
        )}
        {s.orgs.length > 0 && (
          <Card>
            <Rows>{s.orgs.map((o) => <Row key={o.id} title={o.name}
              subtitle={`${ROLE_LABEL[o.role]}${o.gstin ? ` · GSTIN ${o.gstin}` : ''}${overview[o.id] ? `\nToday ${money(overview[o.id].today.sales)} · Month ${money(overview[o.id].month.sales?.total ?? 0)}` : ''}`}
              right="›" onPress={() => open(o.id)} />)}</Rows>
          </Card>
        )}
        {s.orgs.length === 0 && <T muted style={{ marginBottom: 12 }}>{s.local ? 'Create your first business. It is stored on this phone.' : 'You don’t have a business yet. Create one, or ask your employer to invite your email and sign in again.'}</T>}
        {!creating ? <Button kind="secondary" title="+ Create a new business" onPress={() => setCreating(true)} /> : (
          <Card>
            <T h2 style={{ marginBottom: 10 }}>New business</T>
            <ErrorNote error={error} />
            <Field label="Business name" kind="single" value={f.name} onChangeText={set('name')} maxLength={120} error={nameErr} />
            <Field label="GSTIN (optional)" value={f.gstin} onChangeText={set('gstin')} autoCapitalize="characters" maxLength={15}
              error={gstinBad ? 'This GSTIN does not look right (check digit).' : null}
              hint="Leave empty if not GST registered. GST is only charged when a GSTIN is set." />
            <Picker label="State" value={f.stateCode} onChange={set('stateCode')} options={STATE_LIST.map(([c, n]) => ({ value: c, label: `${c} · ${n}` }))} />
            <Field label="Address" value={f.address} onChangeText={set('address')} multiline maxLength={500} />
            <Field label="Phone (optional)" kind="phone" value={f.phone} onChangeText={set('phone')} error={phoneErr} />
            <Button title="Create" onPress={create} busy={busy} disabled={!!formBad} />
          </Card>
        )}
        {s.local ? <Button kind="secondary" title="Restore from a backup file" onPress={restoreFile} style={{ marginTop: 12 }} /> : <Button kind="secondary" title="Sign out" onPress={async () => { await s.logout(); router.replace('/login'); }} style={{ marginTop: 12 }} />}
      </ScrollView>
    </Screen>
  );
}
