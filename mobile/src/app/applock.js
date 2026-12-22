import { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { disableDeviceLock, enableDeviceLock, lockKind, phoneLockReady, removePin, setPin } from '../lib/applock.js';
import { Button, Card, ErrorNote, Field, Note, Screen, T } from '../components/ui.js';

export default function AppLockSettings() {
  const [kind, setKind] = useState(undefined); // undefined = loading, null = off, 'device' | 'pin'
  const [ready, setReady] = useState(true);
  const [pinForm, setPinForm] = useState(false);
  const [pin, setP] = useState('');
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => { setKind(await lockKind()); setReady(await phoneLockReady().catch(() => false)); }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (fn) => { setError(null); try { await fn(); await refresh(); } catch (e) { setError(e); } };
  const savePin = () => run(async () => { await setPin(pin); setP(''); setPinForm(false); });
  const turnOff = () => run(async () => { await removePin(); await disableDeviceLock(); });

  if (kind === undefined) return <Screen />;
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <ErrorNote error={error} />
        <Card>
          <T muted style={{ marginBottom: 12 }}>Keeps your books private if someone borrows your phone. The app asks when it is opened, and after it has been in the background for a minute.</T>
          {kind === 'device' && <Note kind="ok">App lock is on. It uses your fingerprint or the phone's screen lock.</Note>}
          {kind === 'pin' && <Note kind="ok">App lock is on with an app PIN. If your phone has a fingerprint, you can use that instead of typing the PIN.</Note>}
          {kind !== 'device' && (
            <>
              <Button title="Use fingerprint or phone screen lock" onPress={() => run(enableDeviceLock)} disabled={!ready} />
              <T muted small style={{ marginTop: 6, marginBottom: 12 }}>{ready ? 'Recommended. Nothing new to remember, and it asks the same way your phone does.' : 'Your phone has no fingerprint or screen lock yet. Set one in the phone\'s Settings, or use an app PIN below.'}</T>
            </>
          )}
          {!pinForm ? (
            <Button kind="secondary" title={kind === 'pin' ? 'Change app PIN' : 'Use an app PIN instead'} onPress={() => setPinForm(true)} />
          ) : (
            <>
              <Field label={kind === 'pin' ? 'New PIN (4 to 8 digits)' : 'PIN (4 to 8 digits)'} value={pin} onChangeText={setP} kind="digits" secureTextEntry maxLength={8} />
              <Button title="Save PIN" onPress={savePin} disabled={pin.length < 4} />
              <T muted small style={{ marginTop: 6 }}>If you forget the PIN, restore from a backup after reinstalling the app.</T>
            </>
          )}
          {kind && <Button kind="secondary" title="Turn off app lock" onPress={turnOff} style={{ marginTop: 12 }} />}
        </Card>
      </ScrollView>
    </Screen>
  );
}
