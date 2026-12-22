import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { getStore } from '../data/index.js';
import { setMode } from '../lib/mode.js';
import { useSession } from '../lib/session.js';
import { Button, Card, ErrorNote, Field, Screen, T } from '../components/ui.js';
import { nameError } from '../../../shared/fields.js';

// First start: no account, no internet, no server. Just your name; the books live on this phone.
export default function Welcome() {
  const session = useSession();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const nameErr = name ? nameError(name, 'Your name') : null;

  async function start() {
    setBusy(true); setError(null);
    try {
      await getStore().setUser({ id: 'local-user', name: name.trim(), email: '' });
      await session.refresh();
      router.replace('/');
    } catch (e) { setError(e); setBusy(false); }
  }
  async function haveServer() { await setMode('server'); await session.refresh(); router.replace('/login'); }

  return (
    <Screen top>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <T h1 style={{ marginBottom: 4 }}>My Shop</T>
        <T muted style={{ marginBottom: 16 }}>Billing, stock and accounts for your shop. Works fully without internet.</T>
        <Card>
          <ErrorNote error={error} />
          <T style={{ marginBottom: 10 }}>Your books are kept safely on this phone. No account or internet is needed. Use More → Backup to save a copy to a file.</T>
          <Field label="Your name" kind="single" value={name} onChangeText={setName} autoComplete="name" maxLength={120} error={nameErr} />
          <Button title="Start" onPress={start} busy={busy} disabled={!name.trim() || !!nameErr} />
        </Card>
        <View style={{ alignItems: 'center', marginTop: 8 }}>
          <T muted small onPress={haveServer} accessibilityRole="link">I already have a My Shop server · sign in instead</T>
        </View>
      </ScrollView>
    </Screen>
  );
}
