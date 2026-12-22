import { Children } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { getServerUrl } from '../../lib/config.js';
import { router } from 'expo-router';
import { useSession } from '../../lib/session.js';
import { ROLE_LABEL } from '../../lib/format.js';
import { Card, IconBadge, Row, Rows, Screen, T } from '../../components/ui.js';

// A named group of options: a short heading above, the options in one card below.
function Section({ title, children }) {
  if (!Children.toArray(children).length) return null;   // nothing allowed here: no empty heading
  return (
    <>
      <T bold muted small style={{ marginTop: 6, marginBottom: 6, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 }} accessibilityRole="header">{title}</T>
      <Card><Rows>{children}</Rows></Card>
    </>
  );
}

export default function More() {
  const s = useSession();
  const go = (pathname, params) => () => router.push(params ? { pathname, params } : pathname);
  const switchBusiness = async () => { await s.clearOrg(); router.replace('/orgs'); };
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconBadge name="storefront" />
          <View style={{ flex: 1 }}>
            <T h2>{s.org.name}</T>
            <T muted>{s.user.name} · {s.local ? 'On this phone' : ROLE_LABEL[s.org.role]}</T>
          </View>
        </Card>

        <Section title="Record money">
          {s.can('voucher.create.receipt') && <Row icon="arrow-down-circle" title="Receive money" subtitle="From a customer" right="›" onPress={go('/entry', { type: 'receipt' })} />}
          {s.can('voucher.create.payment') && <Row icon="arrow-up-circle" title="Pay / expense" subtitle="Rent, salary, supplier payment…" right="›" onPress={go('/entry', { type: 'payment' })} />}
          {s.can('voucher.create.purchase') && <Row icon="bag-add" title="Enter a purchase" subtitle="Type in a supplier bill by hand" right="›" onPress={go('/purchase')} />}
          {s.can('voucher.create.purchase') && s.on('ocr') && <Row icon="camera" title="Scan purchase invoice" subtitle="Read a supplier bill with the camera" right="›" onPress={go('/scan')} />}
        </Section>

        <Section title="People and reports">
          <Row icon="people" title="Customers & suppliers" right="›" onPress={go('/parties')} />
          <Row icon="bar-chart" title="Reports" subtitle="Profit & loss, GST, dues, stock" right="›" onPress={go('/reports')} />
          {s.org.aiEnabled && s.on('ai') && <Row icon="sparkles" title="Shop summary (AI)" subtitle="Plain-language summary in English, Hindi or Hinglish" right="›" onPress={go('/summary')} />}
          {!s.local && <Row icon="notifications" title="Notifications" subtitle="Cancelled bills, low stock, new members, daily summary" right="›" onPress={go('/notifications')} />}
        </Section>

        {s.local ? (
          <>
            <Section title="Safety and backup">
              <Row icon="cloud-upload" title="Backup & restore" subtitle="Save a copy of your books to a file, or restore one" right="›" onPress={go('/backup')} />
              <Row icon="lock-closed" title="App lock" subtitle="Fingerprint, phone screen lock or a PIN when the app opens" right="›" onPress={go('/applock')} />
            </Section>
            <Section title="Business and settings">
              <Row icon="swap-horizontal" title="Switch business" right="›" onPress={switchBusiness} />
              <Row icon="trash" title="Delete this business" subtitle="Remove it and all its records from this phone" danger onPress={go('/delete-business')} />
              <Row icon="server" title="Server (optional)" subtitle="Not needed. The app works fully on this phone." right="›" onPress={go('/server')} />
            </Section>
          </>
        ) : (
          <>
            <Section title="Your account">
              <Row icon="person-circle" title="Your account" subtitle="Name, password, devices, two-step login, email" right="›" onPress={go('/account')} />
              <Row icon="log-out" title="Sign out" danger onPress={async () => { await s.logout(); router.replace('/login'); }} />
            </Section>
            <Section title="Business and settings">
              <Row icon="swap-horizontal" title="Switch business" right="›" onPress={switchBusiness} />
              <Row icon="server" title="Server" right="›" onPress={go('/server')} />
              <Row icon="help-circle" title="Help & glossary" subtitle="What every word and field means" right="›" onPress={async () => Linking.openURL(`${await getServerUrl()}/help`)} />
            </Section>
          </>
        )}
        {!s.local && <T muted small style={{ textAlign: 'center' }}>Team, settings and the full set of masters are on the website.</T>}
      </ScrollView>
    </Screen>
  );
}