// Small UI kit: themed text, buttons, inputs, cards, list rows and a searchable picker.
import { cleanInput } from '../../../shared/fields.js';
import { Children, cloneElement, isValidElement, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MIN_TAP, SIZE, dark, light } from './theme.js';

export function useTheme() { return useColorScheme() === 'dark' ? dark : light; }

/** True when the phone's font size is set well above normal: screens put side-by-side boxes on top of each other then. */
export function useBigText() { return useWindowDimensions().fontScale >= 1.3; }

const hit = { hitSlop: 4 };

/** Boxes side by side normally; stacked one above the other when the phone's text size is large (so nothing is squeezed). */
export function Cols({ children }) {
  const big = useBigText();
  if (!big) return <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>;
  return <View>{Children.map(children, (k) => (isValidElement(k) ? cloneElement(k, { style: [k.props.style, { flex: undefined }] }) : k))}</View>;
}

// `top` is for screens with no header bar of their own (welcome, lock): keeps them clear of the status bar.
export function Screen({ children, top }) {
  const t = useTheme();
  return <SafeAreaView edges={top ? ['top', 'bottom'] : ['bottom']} style={{ flex: 1, backgroundColor: t.bg }}>{children}</SafeAreaView>;
}

export function T({ style, muted, h1, h2, small, bold, children, ...rest }) {
  const t = useTheme();
  return (
    <Text accessibilityRole={h1 || h2 ? 'header' : undefined}
      style={[{ color: muted ? t.muted : h1 || h2 ? t.ink : t.text, fontSize: h1 ? SIZE.h1 : h2 ? SIZE.h2 : small ? SIZE.small : SIZE.body },
      (h1 || h2 || bold) && { fontWeight: '700' }, style]} {...rest}>{children}</Text>
  );
}

export function Card({ children, style }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12 }, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, style, small, accessibilityLabel }) {
  const t = useTheme();
  const primary = kind === 'primary';
  const off = Boolean(disabled);
  const fg = off ? t.disabledText : primary ? t.onBrand : kind === 'danger' ? t.danger : t.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} onPress={onPress} disabled={disabled || busy}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }} {...hit}
      style={({ pressed }) => [{
        minHeight: MIN_TAP, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
        backgroundColor: off ? t.disabledBg : primary ? t.brand : t.surface, borderWidth: kind === 'primary' && !off ? 1 : 2,
        borderColor: off ? t.border : primary ? t.brand : kind === 'danger' ? t.danger : t.border, borderStyle: off ? 'dashed' : 'solid',
        opacity: pressed ? 0.8 : 1,
      }, style]}>
      {busy ? <ActivityIndicator color={primary ? t.onBrand : t.brand} />
        : <Text style={{ color: fg, fontWeight: '700', fontSize: small ? SIZE.small + 1 : SIZE.body, textAlign: 'center' }}>{title}</Text>}
    </Pressable>
  );
}

// `kind` filters what can be typed: phone, digits, decimal (amounts and quantities) or single (one line of text).
const KIND = { phone: { keyboardType: 'phone-pad', maxLength: 20 }, digits: { keyboardType: 'number-pad' }, decimal: { keyboardType: 'decimal-pad', maxLength: 13 },
  single: {} };
export function Field({ label, hint, error, style, kind, onChangeText, ...rest }) {
  const t = useTheme();
  const input = kind ? { ...KIND[kind], ...rest, onChangeText: (v) => onChangeText?.(cleanInput(kind, v)) } : { ...rest, onChangeText };
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Text style={{ color: t.text, fontWeight: '600', fontSize: SIZE.label, marginBottom: 4 }}>{label}</Text> : null}
      <TextInput placeholderTextColor={t.muted} accessibilityLabel={label} accessibilityHint={error ? `Error: ${error}` : hint} {...input}
        style={{ minHeight: MIN_TAP + 4, borderWidth: error ? 2 : 1, borderColor: error ? t.danger : t.border, borderRadius: 10, paddingHorizontal: 12,
          color: t.ink, backgroundColor: t.surface, fontSize: SIZE.input }} />
      {error ? <Text style={{ color: t.danger, fontSize: SIZE.small, marginTop: 3, fontWeight: '600' }}>{'\u26A0 '}{error}</Text>
        : hint ? <Text style={{ color: t.muted, fontSize: SIZE.small, marginTop: 3 }}>{hint}</Text> : null}
    </View>
  );
}

export function Note({ kind = 'error', children }) {
  const t = useTheme();
  if (!children) return null;
  const bg = kind === 'error' ? t.dangerSoft : kind === 'warn' ? t.warnSoft : t.brandSoft;
  const fg = kind === 'error' ? t.danger : kind === 'warn' ? t.warn : t.brand;
  const word = kind === 'error' ? 'Problem: ' : kind === 'warn' ? 'Please note: ' : '';
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ backgroundColor: bg, borderColor: fg, borderWidth: 1, padding: 12, borderRadius: 10, marginBottom: 10 }}>
      <Text style={{ color: fg, fontSize: SIZE.body }}><Text style={{ fontWeight: '800' }}>{word}</Text>{children}</Text>
    </View>
  );
}

export function ErrorNote({ error }) { return error ? <Note>{error.message || String(error)}</Note> : null; }

export function Loading() {
  const t = useTheme();
  return <View style={{ padding: 30, alignItems: 'center' }}><ActivityIndicator color={t.brand} /></View>;
}

export function Row({ title, subtitle, right, onPress, danger, last }) {
  const t = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: MIN_TAP + 4, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: t.line, gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? t.danger : t.ink, fontSize: SIZE.body, fontWeight: '600' }}>{title}</Text>
        {subtitle ? <Text style={{ color: t.muted, fontSize: SIZE.small }}>{subtitle}</Text> : null}
      </View>
      {typeof right === 'string' ? <Text importantForAccessibility="no" style={{ color: t.ink, fontWeight: '600', fontSize: SIZE.body, fontVariant: ['tabular-nums'] }}>{right}</Text> : right}
    </View>
  );
  // One spoken item per row: "Title, subtitle, amount". The "›" arrow is decoration.
  const spoken = [title, subtitle, typeof right === 'string' && right !== '›' ? right : null].filter(Boolean).join(', ');
  return onPress
    ? <Pressable accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress}>{body}</Pressable>
    : <View accessible accessibilityLabel={spoken}>{body}</View>;
}

/** Wrap a group of Rows: draws the line between rows only, never under the last (or only) one. */
export function Rows({ children }) {
  const kids = Children.toArray(children);
  return <>{kids.map((k, i) => (i === kids.length - 1 && isValidElement(k) ? cloneElement(k, { last: true }) : k))}</>;
}

export function Chips({ options, value, onChange }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {options.map(([k, label]) => {
        const active = k === value;
        return (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: active, checked: active }}
            style={{ minHeight: MIN_TAP, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: active ? 2 : 1, borderColor: active ? t.brand : t.border, backgroundColor: active ? t.brand : t.surface }}>
            <Text style={{ color: active ? t.onBrand : t.text, fontWeight: '600', fontSize: SIZE.small + 1 }}>{active ? '\u2713 ' : ''}{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A field that opens a searchable list. options: [{value, label, sub}] */
export function Picker({ label, a11yLabel, value, options, onChange, create, clearLabel, placeholder = 'Choose…', allowClear }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(s)) : options;
  }, [q, options]);
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={{ color: t.text, fontWeight: '600', fontSize: SIZE.label, marginBottom: 4 }}>{label}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? a11yLabel ?? 'Choice'}: ${selected ? selected.label : 'nothing chosen'}`} accessibilityHint="Opens a list to choose from"
        onPress={() => setOpen(true)}
        style={{ minHeight: MIN_TAP + 4, borderWidth: 1, borderColor: t.border, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.surface }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: selected ? t.ink : t.muted, fontSize: SIZE.input, flexShrink: 1 }}>{selected ? selected.label : placeholder}</Text>
          <Text importantForAccessibility="no" style={{ color: t.muted, fontSize: SIZE.input, marginLeft: 8 }}>{'\u25BE'}</Text>
        </View>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => (creating ? setCreating(false) : setOpen(false))}>
        <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: 14 }}>
          {creating && create ? (
            <ScrollView keyboardShouldPersistTaps="handled">
              {create.render({ back: () => setCreating(false), done: () => { setCreating(false); setOpen(false); setQ(''); } })}
            </ScrollView>
          ) : (<>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <TextInput autoFocus value={q} onChangeText={setQ} placeholder="Search…" placeholderTextColor={t.muted} accessibilityLabel="Search the list"
              style={{ flex: 1, minHeight: MIN_TAP + 4, borderWidth: 1, borderColor: t.border, borderRadius: 10, paddingHorizontal: 12, fontSize: SIZE.input, color: t.ink, backgroundColor: t.surface }} />
            <Button small kind="secondary" title="Close" onPress={() => setOpen(false)} />
          </View>
          {create && <Button kind="secondary" title={create.label} onPress={() => setCreating(true)} style={{ marginBottom: 10 }} />}
          {allowClear && <Row title={clearLabel ?? placeholder} onPress={() => { onChange(null); setOpen(false); }} />}
          <FlatList data={filtered} keyExtractor={(o) => String(o.value)} keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => <Row title={item.label} subtitle={item.sub} onPress={() => { onChange(item.value); setOpen(false); setQ(''); }} />}
            ListEmptyComponent={<T muted style={{ padding: 20, textAlign: 'center' }}>Nothing found.</T>} />
          </>)}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

export function Totals({ lines }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: 8 }}>
      {lines.map(([label, value, grand]) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 4,
          borderTopWidth: grand ? 1 : 0, borderColor: t.border, marginTop: grand ? 6 : 0, paddingTop: grand ? 8 : 4 }}>
          <Text style={{ color: grand ? t.ink : t.text, fontWeight: grand ? '800' : '400', fontSize: grand ? SIZE.h2 : SIZE.body }}>{label}</Text>
          <Text style={{ color: grand ? t.ink : t.text, fontWeight: grand ? '800' : '500', fontSize: grand ? SIZE.h2 : SIZE.body, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}
