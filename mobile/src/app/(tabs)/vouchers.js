import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api.js';
import { useLoad, useSession } from '../../lib/session.js';
import { money, shortDate, VOUCHER_TYPES } from '../../lib/format.js';
import { Chips, ErrorNote, Loading, Row, Screen, T } from '../../components/ui.js';

const ICON = { sales: 'cart', purchase: 'bag-handle', receipt: 'arrow-down-circle', payment: 'arrow-up-circle' };
const FILTERS = [['', 'All'], ['sales', 'Sales'], ['purchase', 'Purchases'], ['receipt', 'Receipts'], ['payment', 'Payments']];

export default function Vouchers() {
  const s = useSession();
  const [type, setType] = useState('');
  const list = useLoad(() => api.get(`/orgs/${s.org.id}/vouchers`, { type, limit: 200 }), [s.org.id, type]);
  useFocusEffect(useCallback(() => { list.reload(); }, [list.reload]));
  return (
    <Screen>
      <FlatList
        contentContainerStyle={{ padding: 14 }}
        data={list.data?.vouchers ?? []}
        keyExtractor={(v) => v.id}
        refreshControl={<RefreshControl refreshing={list.loading && !!list.data} onRefresh={list.reload} />}
        ListHeaderComponent={<View><Chips scroll options={FILTERS} value={type} onChange={setType} /><ErrorNote error={list.error} /></View>}
        ListEmptyComponent={list.loading ? <Loading /> : <T muted style={{ textAlign: 'center', padding: 20 }}>No bills or entries yet. Make a sale from Home and it will show here.</T>}
        renderItem={({ item: v }) => (
          <Row icon={ICON[v.type] ?? 'document-text'} tone={v.status === 'cancelled' ? 'muted' : undefined} title={`${v.label}${v.status === 'cancelled' ? ' · cancelled' : ''}`} subtitle={`${shortDate(v.date)} · ${VOUCHER_TYPES[v.type]}${v.partyName ? ` · ${v.partyName}` : ''}`}
            right={money(v.total)} onPress={() => router.push(`/voucher/${v.id}`)} />
        )}
      />
    </Screen>
  );
}
