import { useCallback } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api.js';
import { useLoad, useSession } from '../../lib/session.js';
import { money, qty } from '../../lib/format.js';
import { ActionTile, Card, ErrorNote, Cols, Row, Rows, Screen, T, useTheme } from '../../components/ui.js';

const bills = (n = 0) => `${n} ${n === 1 ? 'bill' : 'bills'}`;
const dash = '\u2013';
function Small({ label, value }) {
  return <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1 }}><T muted small>{label}</T><T bold>{value}</T></View>;
}

export default function Home() {
  const s = useSession();
  const t = useTheme();
  const d = useLoad(() => api.get(`/orgs/${s.org.id}/reports/dashboard`), [s.org.id]);
  useFocusEffect(useCallback(() => { d.reload(); }, [d.reload]));
  const m = d.data?.month ?? {};
  const v = (x) => (d.data ? money(x) : dash);   // the card keeps its size while loading, so the buttons below never jump
  const scan = s.can('voucher.create.purchase') && s.on('ocr');
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }} refreshControl={<RefreshControl refreshing={d.loading && !!d.data} onRefresh={d.reload} />}>
        {/* 1. Today's numbers first: the question most people open the app to answer. */}
        <View style={{ backgroundColor: t.brandSoft, borderColor: t.brand, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <View accessible accessibilityLabel={`Sales today: ${v(d.data?.today.sales)}`}>
            <T muted>Sales today</T>
            <T h1 style={{ marginTop: 2 }}>{v(d.data?.today.sales)}</T>
          </View>
          <View style={{ height: 1, backgroundColor: t.line, marginVertical: 10 }} />
          <Cols>
            <Small label="This month" value={v(m.sales?.total ?? 0)} />
            <Small label="Cash & bank" value={v(d.data?.cashAndBank)} />
            <Small label="Stock value" value={v(d.data?.stockValue)} />
          </Cols>
        </View>
        <ErrorNote error={d.error} />

        {/* 2. The two jobs done most, big. 3. The rest, smaller but still clearly buttons. */}
        <Cols>
          {s.can('voucher.create.sales') && <ActionTile strength="primary" icon="cart" title="New sale" onPress={() => router.push('/sell')} style={{ flex: 1, marginBottom: 8 }} />}
          {s.can('voucher.create.purchase') && <ActionTile strength="strong" icon="bag-add" title="New purchase" onPress={() => router.push('/purchase')} style={{ flex: 1, marginBottom: 8 }} />}
        </Cols>
        <Cols>
          {s.can('voucher.create.receipt') && <ActionTile icon="arrow-down-circle" title="Receipt" onPress={() => router.push({ pathname: '/entry', params: { type: 'receipt' } })} style={{ flex: 1, marginBottom: 8 }} />}
          {s.can('voucher.create.payment') && <ActionTile icon="arrow-up-circle" title="Expense" onPress={() => router.push({ pathname: '/entry', params: { type: 'payment' } })} style={{ flex: 1, marginBottom: 8 }} />}
          {scan && <ActionTile icon="camera" title="Scan bill" onPress={() => router.push('/scan')} style={{ flex: 1, marginBottom: 8 }} />}
        </Cols>
        <Cols>
          <ActionTile icon="people" title="Customers & suppliers" onPress={() => router.push('/parties')} style={{ flex: 1, marginBottom: 12 }} />
          <ActionTile icon="bar-chart" title="Reports" onPress={() => router.push('/reports')} style={{ flex: 1, marginBottom: 12 }} />
        </Cols>

        {d.data && (
          <>
            <Card>
              <T h2 style={{ marginBottom: 4 }}>This month</T>
              <Rows>
                <Row icon="cart" title="Sales" subtitle={bills(m.sales?.count)} right={money(m.sales?.total ?? 0)} />
                <Row icon="bag-handle" title="Purchases" subtitle={bills(m.purchase?.count)} right={money(m.purchase?.total ?? 0)} />
                <Row icon="arrow-down-circle" title="Receipts" subtitle={`${m.receipt?.count ?? 0}`} right={money(m.receipt?.total ?? 0)} />
                <Row icon="arrow-up-circle" title="Payments" subtitle={`${m.payment?.count ?? 0}`} right={money(m.payment?.total ?? 0)} />
              </Rows>
            </Card>
            <Card>
              <T h2 style={{ marginBottom: 4 }}>Low stock</T>
              {d.data.lowStock.length === 0 ? <T muted>Nothing is below its reorder level.</T>
                : <Rows>{d.data.lowStock.map((i) => <Row key={i.itemId} icon="warning" tone="warn" title={i.name} right={`${qty(i.qty)} ${i.unit}`} />)}</Rows>}
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
