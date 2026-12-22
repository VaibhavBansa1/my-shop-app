import { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { getBackend } from '../data/index.js';
import { useSession } from '../lib/session.js';
import { Button, Card, ErrorNote, Note, Screen, T } from '../components/ui.js';

// Backup and restore without any cloud: one file you can keep on a pen drive, WhatsApp to yourself, or email.
export default function Backup() {
  const s = useSession();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  async function save() {
    setBusy('save'); setError(null); setDone(null);
    try {
      const data = await getBackend().handle('GET', `/orgs/${s.org.id}/export/backup`);
      const stamp = new Date().toISOString().slice(0, 10);
      const file = new File(Paths.cache, `myshop-${s.org.name.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 30)}-${stamp}.json`);
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(data));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your My Shop backup' });
      setDone('Backup file created. Keep it somewhere safe, away from this phone.');
    } catch (e) { setError(e); }
    setBusy(null);
  }

  async function restore() {
    setBusy('restore'); setError(null); setDone(null);
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*', '*/*'], copyToCacheDirectory: true });
      if (r.canceled) { setBusy(null); return; }
      const text = await new File(r.assets[0].uri).text();
      const org = await getBackend().restore(text);
      await s.refresh();
      Alert.alert('Restored', `"${org.name}" is now on this phone. Your existing businesses were not changed.`);
      router.replace('/orgs');
    } catch (e) { setError(e); }
    setBusy(null);
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <ErrorNote error={error} />
        {done && <Note kind="ok">{done}</Note>}
        <Card>
          <T h2>Save a backup</T>
          <T muted style={{ marginVertical: 8 }}>Everything about "{s.org.name}": items, customers, bills and entries, in one file. Do this regularly, because if the phone is lost or broken, the backup is the only other copy.</T>
          <Button title="Save backup file" onPress={save} busy={busy === 'save'} />
        </Card>
        <Card>
          <T h2>Restore a backup</T>
          <T muted style={{ marginVertical: 8 }}>Pick a backup file. It is added as a new business, so nothing already on this phone is replaced or lost. A damaged file is refused.</T>
          <Button kind="secondary" title="Choose backup file" onPress={restore} busy={busy === 'restore'} />
        </Card>
      </ScrollView>
    </Screen>
  );
}
