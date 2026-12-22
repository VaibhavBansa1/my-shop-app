import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { checkPin, hasPin } from '../lib/applock.js';
import { Button, Card, ErrorNote, Field, Screen, T } from './ui.js';

const AFTER_MS = 60_000;

/** Shows a PIN screen instead of the app while locked. Locks on start and after a minute in the background. */
export default function LockGate({ children }) {
  const [state, setState] = useState('checking'); // checking | locked | open
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState(null);
  const leftAt = useRef(null);

  const evaluate = useCallback(async () => setState((await hasPin()) ? 'locked' : 'open'), []);
  useEffect(() => { evaluate(); }, [evaluate]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next) => {
      if (next === 'background' || next === 'inactive') leftAt.current ??= Date.now();
      else if (next === 'active') {
        const away = leftAt.current ? Date.now() - leftAt.current : 0;
        leftAt.current = null;
        if (away >= AFTER_MS && (await hasPin())) setState('locked');
      }
    });
    return () => sub.remove();
  }, []);

  async function unlock() {
    const r = await checkPin(pin);
    if (r.ok) { setPin(''); setMsg(null); setState('open'); return; }
    setPin('');
    setMsg(r.waitSeconds ? `Too many wrong tries. Wait ${r.waitSeconds} seconds.` : 'That PIN is not right.');
  }

  if (state === 'open') return children;
  if (state === 'checking') return <Screen top />;
  return (
    <Screen top>
      <Card style={{ margin: 16 }}>
        <T h2 style={{ marginBottom: 8 }}>My Shop is locked</T>
        {msg && <ErrorNote error={{ message: msg }} />}
        <Field label="PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} onSubmitEditing={unlock} autoFocus />
        <Button title="Unlock" onPress={unlock} disabled={pin.length < 4} />
      </Card>
    </Screen>
  );
}
