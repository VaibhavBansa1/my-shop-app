import { useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { api } from '../lib/api.js';
import { useSession } from '../lib/session.js';
import { Button, Card, ErrorNote, Field, Note, Screen, T } from '../components/ui.js';

// Remove one business from this phone. Only this business goes; the others are not touched.
export default function DeleteBusiness() {
  const s = useSession();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Remember which business this screen is for: once it is deleted the session no longer has one.
  const [target] = useState(() => ({ id: s.org.id, name: s.org.name }));
  const name = target.name;
  const matches = typed.trim() === name;

  async function remove() {
    setBusy(true); setError(null);
    try {
      await api.del(`/orgs/${target.id}`, { confirmName: typed.trim() });
      const left = (await api.get('/orgs')).orgs;
      // Never leave a moment with no business while this screen's parents are still showing it:
      // move straight to another business, or clear it and leave in the same step.
      if (left.length === 1) { await s.selectOrg(left[0].id); router.replace('/home'); }
      else { await s.clearOrg(); router.replace('/orgs'); }   // pick one, or create the first business again
      s.refresh();
    } catch (e) { setError(e); setBusy(false); }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <ErrorNote error={error} />
        <Note kind="warn">This removes "{name}" from this phone for good: every bill, item, stock figure, customer, supplier and entry in it will be gone. It cannot be undone.</Note>
        <Card>
          <T h2>1. Keep a copy first (recommended)</T>
          <T muted style={{ marginVertical: 8 }}>A backup file is the only way to bring this business back.</T>
          <Button kind="secondary" title="Save a backup file" onPress={() => router.push('/backup')} disabled={busy} />
        </Card>
        <Card>
          <T h2>2. Type the business name</T>
          <T muted style={{ marginVertical: 8 }}>Type exactly: <T bold>{name}</T></T>
          <Field label="Business name" kind="single" value={typed} onChangeText={setTyped} autoCapitalize="none" maxLength={120} />
          <Button kind="danger" title={`Delete "${name}" for good`} onPress={remove} busy={busy} disabled={!matches} />
        </Card>
        <Button kind="secondary" title="Keep it" onPress={() => router.back()} disabled={busy} />
      </ScrollView>
    </Screen>
  );
}
