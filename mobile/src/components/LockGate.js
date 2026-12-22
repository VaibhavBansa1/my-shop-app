import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { askPhone, checkPin, fingerprintReady, lockKind, phoneLockReady } from '../lib/applock.js';
import { Button, Card, ErrorNote, Field, Screen, T } from './ui.js';

const AFTER_MS = 60_000;

/**
 * Shows a lock screen instead of the app while locked. Locks on start and after a minute in the background.
 * 'device' lock: Android's fingerprint / screen-lock prompt opens by itself. 'pin' lock (older setting): the app's PIN,
 * with a fingerprint button when the phone has one. If the phone's screen lock was removed after turning the lock on,
 * the app opens (there is nothing left to check against) rather than locking the owner out of their own books.
 */
export default function LockGate({ children }) {
  const [state, setState] = useState('checking'); // checking | locked | open
  const [kind, setKind] = useState(null);         // 'device' | 'pin'
  const [finger, setFinger] = useState(false);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState(null);
  const leftAt = useRef(null);
  const asking = useRef(false);

  const tryPhone = useCallback(async (k, fingerOnly) => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await askPhone({ fingerOnly })) { setMsg(null); setState('open'); }
      else if (k === 'device') setMsg('Not confirmed. Tap the button to try again.');
    } catch { setMsg('The phone could not check you. Tap the button to try again.'); }
    finally { asking.current = false; }
  }, []);

  const lock = useCallback(async () => {
    const k = await lockKind();
    if (!k) { setState('open'); return; }
    if (k === 'device' && !(await phoneLockReady())) { setState('open'); return; }
    const f = k === 'pin' ? await fingerprintReady().catch(() => false) : false;
    setKind(k); setFinger(f); setMsg(null); setState('locked');
    if (k === 'device') tryPhone(k, false); else if (f) tryPhone(k, true);
  }, [tryPhone]);

  useEffect(() => { lock(); }, [lock]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next) => {
      if (next === 'background') leftAt.current ??= Date.now();
      else if (next === 'active' && leftAt.current) {
        const away = Date.now() - leftAt.current;
        leftAt.current = null;
        if (away >= AFTER_MS) lock();
      }
    });
    return () => sub.remove();
  }, [lock]);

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
        {kind === 'device' ? (
          <Button title="Unlock with fingerprint or screen lock" onPress={() => tryPhone('device', false)} />
        ) : (
          <>
            {finger && <Button title="Unlock with fingerprint" onPress={() => tryPhone('pin', true)} style={{ marginBottom: 12 }} />}
            <Field label={finger ? 'Or type your PIN' : 'PIN'} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} onSubmitEditing={unlock} autoFocus={!finger} />
            <Button title="Unlock" onPress={unlock} disabled={pin.length < 4} />
          </>
        )}
      </Card>
    </Screen>
  );
}
