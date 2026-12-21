import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { hasPin, removePin, setPin } from '../lib/applock.js';
import { Button, Card, ErrorNote, Field, Note, Screen, T } from '../components/ui.js';

export default function AppLockSettings() {
  const [on, setOn] = useState(null);
  const [pin, setP] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { hasPin().then(setOn); }, []);
  async function save() {
    setError(null);
    try { await setPin(pin); setOn(true); setP(''); router.back(); } catch (e) { setError(e); }
  }
  if (on === null) return <Screen />;
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <ErrorNote error={error} />
        <Card>
          <T muted style={{ marginBottom: 8 }}>Ask for a PIN every time the app is opened, and after it has been in the background for a minute. This keeps your books private if someone borrows your phone. If you forget the PIN, restore from a backup after reinstalling the app.</T>
          <Field label={on ? 'New PIN (4 to 8 digits)' : 'PIN (4 to 8 digits)'} value={pin} onChangeText={setP} keyboardType="number-pad" secureTextEntry maxLength={8} />
          <Button title={on ? 'Change PIN' : 'Turn on app lock'} onPress={save} disabled={pin.length < 4} />
          {on && <Button kind="secondary" title="Turn off app lock" onPress={async () => { await removePin(); setOn(false); }} style={{ marginTop: 8 }} />}
        </Card>
        {on && <Note kind="ok">App lock is on.</Note>}
      </ScrollView>
    </Screen>
  );
}
