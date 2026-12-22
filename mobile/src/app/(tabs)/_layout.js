import { useEffect, useState } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { api } from '../../lib/api.js';
import { Text } from 'react-native';

import { useSession } from '../../lib/session.js';
import { Icon, Loading, Screen, useTheme } from '../../components/ui.js';
import { SIZE } from '../../components/theme.js';

const icon = (name, filled) => ({ color, focused }) => <Icon name={focused ? filled : name} size={26} color={color} />;

// Tab names stay on one line: they follow the phone's text size only up to 1.15x (the bar is narrow), the screens themselves follow it fully.
const label = (text) => ({ color }) => <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color, fontSize: SIZE.tab, fontWeight: '600' }}>{text}</Text>;

export default function TabsLayout() {
  const s = useSession();
  const t = useTheme();
  // Unread notifications badge on the More tab (refreshed every minute).
  const [unread, setUnread] = useState(0);
  const orgId = s.org?.id;
  useEffect(() => {
    if (!orgId) return undefined;
    let alive = true;
    const load = () => api.get(`/orgs/${orgId}/notifications`, { unread: 1, limit: 1 }).then((r) => alive && setUnread(r.unread)).catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(timer); };
  }, [orgId]);
  if (!s.ready) return <Screen><Loading /></Screen>;
  if (!s.user) return <Redirect href="/" />;
  if (!s.org) return <Redirect href="/orgs" />;
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: t.brand, tabBarInactiveTintColor: t.muted,
      tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.outline, borderTopWidth: 1, minHeight: 64 },
      
      headerStyle: { backgroundColor: t.surface }, headerTintColor: t.ink, sceneStyle: { backgroundColor: t.bg },
    }}>
      <Tabs.Screen name="home" options={{ title: s.org.name, tabBarLabel: label('Home'), tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="sell" options={{ title: 'New sale', tabBarLabel: label('Sell'), tabBarIcon: icon('add-circle-outline', 'add-circle'), href: s.can('voucher.create.sales') ? undefined : null }} />
      <Tabs.Screen name="vouchers" options={{ title: 'Vouchers', tabBarLabel: label('Vouchers'), tabBarIcon: icon('receipt-outline', 'receipt') }} />
      <Tabs.Screen name="stock" options={{ title: 'Stock', tabBarLabel: label('Stock'), tabBarIcon: icon('cube-outline', 'cube') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarLabel: label('More'), tabBarIcon: icon('ellipsis-horizontal-circle-outline', 'ellipsis-horizontal-circle'), tabBarBadge: unread > 0 ? unread : undefined }} />
    </Tabs>
  );
}
