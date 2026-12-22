import { ScrollView, View } from 'react-native';
import { Pressable, Text } from 'react-native';
import { CHOICES, THEMES, SIZE, MIN_TAP } from '../components/theme.js';
import { Card, Icon, Screen, T, useTheme, useThemeChoice } from '../components/ui.js';

// A tiny picture of each look: a page colour, a card, a button and two lines of text.
function Swatch({ palette }) {
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: 64, height: 52, borderRadius: 8, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.border, padding: 6, justifyContent: 'space-between' }}>
      <View style={{ height: 6, width: 34, borderRadius: 3, backgroundColor: palette.ink }} />
      <View style={{ height: 6, width: 24, borderRadius: 3, backgroundColor: palette.muted }} />
      <View style={{ height: 12, borderRadius: 4, backgroundColor: palette.brand }} />
    </View>
  );
}
function SystemSwatch() {
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: 64, height: 52, flexDirection: 'row', borderRadius: 8, overflow: 'hidden' }}>
      <View style={{ flex: 1, backgroundColor: THEMES.light.bg }}><View style={{ margin: 6, height: 6, borderRadius: 3, backgroundColor: THEMES.light.ink }} /></View>
      <View style={{ flex: 1, backgroundColor: THEMES.dark.bg }}><View style={{ margin: 6, height: 6, borderRadius: 3, backgroundColor: THEMES.dark.ink }} /></View>
    </View>
  );
}

export default function Appearance() {
  const t = useTheme();
  const { choice, setChoice } = useThemeChoice();
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <T muted style={{ marginBottom: 12 }}>Choose how the app looks. It changes straight away and is remembered. Bills you share or print as PDF are always on white.</T>
        {CHOICES.map((c) => {
          const on = c.id === choice;
          return (
            <Pressable key={c.id} accessibilityRole="radio" accessibilityLabel={`${c.label}. ${c.hint}`} accessibilityState={{ selected: on, checked: on }} onPress={() => setChoice(c.id)}
              style={{ minHeight: MIN_TAP + 24, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, marginBottom: 10, borderRadius: 14, backgroundColor: t.surface, borderWidth: on ? 3 : 1.5, borderColor: on ? t.brand : t.border }}>
              {c.id === 'system' ? <SystemSwatch /> : <Swatch palette={THEMES[c.id]} />}
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.ink, fontSize: SIZE.body, fontWeight: '700' }}>{c.label}</Text>
                <Text style={{ color: t.muted, fontSize: SIZE.small }}>{c.hint}</Text>
              </View>
              {on ? <Icon name="checkmark-circle" size={28} color={t.brand} /> : <Icon name="ellipse-outline" size={28} color={t.muted} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
