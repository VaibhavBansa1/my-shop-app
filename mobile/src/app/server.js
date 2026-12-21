import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { getMode, setMode } from '../lib/mode.js';
import { useSession } from '../lib/session.js';
import { getServerUrl, setServerUrl, DEFAULT_URL } from '../lib/config.js';
import { Button, Card, ErrorNote, Field, Screen, T } from '../components/ui.js';

export default function Server() {
  const session = useSession();
  const [mode, setM] = useState('local');
  const [url, setUrl] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { getServerUrl().then(setUrl); getMode().then(setM); }, []);
  async function choose(m) { await setMode(m); setM(m); await session.refresh(); router.replace('/'); }
  async function save() {
    setError(null);
    try {
      const saved = await setServerUrl(url);
      const res = await fetch(`${saved}/api/health`).catch(() => null);
      if (!res?.ok) throw new Error('Saved, but the server did not answer. Check the address.');
      router.back();
    } catch (e) { setError(e); }
  }
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Card>
          <T bold>{mode === 'local' ? 'Working on this phone (no server).' : 'Using a My Shop server.'}</T>
          <T muted small style={{ marginVertical: 6 }}>{mode === 'local'
            ? 'Your books are stored on this phone and work without internet. A server is only needed if you want to share data across devices; it is not set up yet in this version.'
            : 'Books on the server are separate from the books on this phone.'}</T>
          {mode === 'server' && <Button kind="secondary" title="Work on this phone instead" onPress={() => choose('local')} style={{ marginBottom: 10 }} />}
        </Card>
        <Card>
          <T style={{ marginBottom: 10 }}>The address of your My Shop server. Use https. For testing with a computer on your own Wi-Fi, http://192.168.x.x:3000 also works.</T>
          <ErrorNote error={error} />
          <Field label="Server address" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={DEFAULT_URL} />
          <Button title="Save and test" onPress={save} />
          {mode === 'local' && <Button kind="secondary" title="Use this server instead of the phone" onPress={async () => { await save(); await choose('server'); }} style={{ marginTop: 8 }} />}
        </Card>
      </ScrollView>
    </Screen>
  );
}
