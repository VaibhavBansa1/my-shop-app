import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api } from '../../lib/api.js';
import { useLoad, useSession } from '../../lib/session.js';
import { invoiceHtml } from '../../lib/invoiceHtml.js';
import { absUrl } from '../../lib/images.js';
import { safeFileName } from '../../../../shared/labels.js';
import { amount, date, money, qty, unitLabel, VOUCHER_TYPES } from '../../lib/format.js';
import { Button, Card, ErrorNote, Field, Loading, Note, Row, Rows, Screen, T, Totals, Cols } from '../../components/ui.js';

export default function VoucherView() {
  const { id } = useLocalSearchParams();
  const s = useSession();
  const v = useLoad(() => api.get(`/orgs/${s.org.id}/vouchers/${id}`), [s.org.id, id]);
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const printed = await Print.printToFileAsync({ html: invoiceHtml(s.org, v.data, { logoUrl: absUrl(s.org.logo?.medium) }) });
      // The print tool gives the file a random name; copy it to one made from the bill number (INV-26-27-2.pdf).
      let uri = printed.uri;
      try {
        const named = new File(Paths.cache, `${safeFileName(v.data.label)}.pdf`);
        if (named.exists) named.delete();
        new File(printed.uri).copy(named);
        uri = named.uri;
      } catch { /* keep the random name rather than fail to share */ }
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: v.data.label, UTI: 'com.adobe.pdf' });
      else await Print.printAsync({ uri });
    } catch (e) { setError(e); }
    setBusy(false);
  }
  async function cancel() {
    setError(null);
    try { await api.post(`/orgs/${s.org.id}/vouchers/${id}/cancel`, { reason }); setCancelling(false); v.reload(); }
    catch (e) { setError(e); }
  }

  if (!v.data) return <Screen>{v.loading ? <Loading /> : <ErrorNote error={v.error} />}</Screen>;
  const d = v.data;
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <ErrorNote error={error} />
        {d.status === 'cancelled' && <Note>Cancelled{d.cancelReason ? `: ${d.cancelReason}` : ''}. Not counted in reports.</Note>}
        <Card>
          <T h2>{d.label}</T>
          <T muted>{VOUCHER_TYPES[d.type]} · {date(d.date)}</T>
          {d.paidBy === 'upi' ? <T style={{ marginTop: 6 }}>Paid by: <T bold>UPI</T></T> : d.partyName ? <T style={{ marginTop: 6 }}>Party: <T bold>{d.partyName}</T></T> : null}
          {d.reference ? <T muted>Ref: {d.reference}</T> : null}
        </Card>
        <Card>
          <Rows>{d.items.length > 0
            ? d.items.map((i, n) => <Row key={n} title={i.name} subtitle={`${qty(i.qty)} ${unitLabel(i.qty, i.unit)} × ${amount(i.rate)}${i.gstRate ? ` · GST ${i.gstRate}%` : ''}`} right={amount(i.taxableValue)} />)
            : d.entries.map((e, n) => <Row key={n} title={e.ledgerName} right={e.debit ? `Dr ${amount(e.debit)}` : `Cr ${amount(e.credit)}`} />)}</Rows>
          <Totals lines={[
            ...(d.items.length ? [['Taxable value', money(d.taxableTotal)], ...(d.taxTotal ? [['GST', money(d.taxTotal)]] : []), ...(d.roundOff ? [['Round off', money(d.roundOff)]] : [])] : []),
            ['Total', money(d.total), true],
          ]} />
          {d.narration ? <T muted style={{ marginTop: 8 }}>{d.narration}</T> : null}
        </Card>
        <Button title="Share / print PDF" onPress={share} busy={busy} style={{ marginBottom: 10 }} />
        {d.status === 'posted' && d.type === 'sales' && s.can('voucher.cancel') && !cancelling && (
          <Button kind="secondary" title="Correct this bill" onPress={() => router.push({ pathname: '/sell', params: { from: d.id } })} style={{ marginBottom: 10 }} />
        )}
        {d.status === 'posted' && s.can('voucher.cancel') && !cancelling && <Button kind="danger" title="Cancel this voucher" onPress={() => setCancelling(true)} />}
        {cancelling && (
          <Card>
            <Field label="Reason for cancelling" kind="single" value={reason} onChangeText={setReason} maxLength={300}
              hint="Cancelled vouchers stay on record with this reason, so numbering and the audit trail stay complete." />
            <Cols>
              <Button kind="danger" title="Confirm cancel" disabled={!reason.trim()} onPress={() => Alert.alert('Cancel voucher?', 'This cannot be undone.', [{ text: 'Keep' }, { text: 'Cancel it', style: 'destructive', onPress: cancel }])} style={{ flex: 1 }} />
              <Button kind="secondary" title="Keep" onPress={() => setCancelling(false)} style={{ flex: 1 }} />
            </Cols>
          </Card>
        )}
        <T muted small style={{ marginTop: 10 }}>Entered by {d.createdBy}</T>
      </ScrollView>
    </Screen>
  );
}
