// Small UI kit: themed text, buttons, inputs, cards, list rows and a searchable picker.
import { cleanInput } from '../../../shared/fields.js';
import { Children, cloneElement, createContext, isValidElement, useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DEFAULT_CHOICE, MIN_TAP, SIZE, resolveTheme } from './theme.js';
import { MONTHS, parts, step } from '../lib/dates.js';
import { date as fmtDate, today } from '../lib/format.js';

/** Holds the chosen look; ThemeProvider (components/ThemeProvider.js) fills it. Without a provider the app follows the phone. */
export const ThemeContext = createContext({ choice: DEFAULT_CHOICE, setChoice: () => {} });
export function useThemeChoice() { return useContext(ThemeContext); }
export function useTheme() {
  const { choice } = useContext(ThemeContext);
  return resolveTheme(choice, useColorScheme());
}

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

/** One icon family everywhere. Decorative: the words next to it are what is read aloud. */
export function Icon({ name, size = 24, color, style }) {
  const t = useTheme();
  return <Ionicons name={name} size={size} color={color ?? t.ink} importantForAccessibility="no" accessible={false} style={style} />;
}

/**
 * A big, obviously pressable tile: an icon above a short word, with a real border.
 * strength: 'primary' (filled), 'strong' (tinted with a thick brand outline), 'light' (white with an outline).
 */
export function ActionTile({ title, icon, onPress, strength = 'light', style }) {
  const t = useTheme();
  const fg = strength === 'primary' ? t.onBrand : strength === 'strong' ? t.brand : t.ink;
  const bg = strength === 'primary' ? t.brand : strength === 'strong' ? t.brandSoft : t.surface;
  const border = strength === 'light' ? t.border : t.brand;
  const big = strength !== 'light';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} {...hit}
      style={({ pressed }) => [{ minHeight: big ? 80 : MIN_TAP + 14, borderRadius: 14, borderWidth: strength === 'light' ? 1.5 : 2, borderColor: border, backgroundColor: bg,
        alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 8, gap: 2, opacity: pressed ? 0.8 : 1 }, style]}>
      <Icon name={icon} size={big ? 30 : 24} color={fg} />
      <Text style={{ color: fg, fontWeight: '700', fontSize: big ? SIZE.body + 1 : SIZE.small + 1, textAlign: 'center' }}>{title}</Text>
    </Pressable>
  );
}

/** A small round-cornered square holding an icon: leads a list row so rows are easy to tell apart at a glance. */
export function IconBadge({ name, tone = 'brand' }) {
  const t = useTheme();
  const fg = tone === 'warn' ? t.warn : tone === 'danger' ? t.danger : tone === 'muted' ? t.muted : t.brand;
  const bg = tone === 'warn' ? t.warnSoft : tone === 'danger' ? t.dangerSoft : tone === 'muted' ? t.disabledBg : t.brandSoft;
  return <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={name} size={22} color={fg} /></View>;
}

/** Stays at the bottom of a bill screen so the total and Save are always in view (no scrolling to find them). */
export function BillFooter({ total, children }) {
  const t = useTheme();
  const big = useBigText();   // at the largest text size the footer gives the bill more room
  return (
    <View style={{ backgroundColor: t.surface, borderTopWidth: 1, borderColor: t.border, padding: 12, gap: 8 }}>
      <View accessible accessibilityLabel={`Total: ${total ?? 'nothing yet'}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Text style={{ color: t.text, fontSize: SIZE.body, fontWeight: '600' }}>Total</Text>
        <Text style={{ color: t.ink, fontSize: big ? SIZE.h2 : SIZE.h1, fontWeight: '800', fontVariant: ['tabular-nums'], flexShrink: 1 }}>{total ?? '—'}</Text>
      </View>
      {children}
    </View>
  );
}

/** A date shown the way the lists show it ("22 Dec 2026"); tapping opens a small picker with Today, Yesterday and day / month / year steppers. */
export function DateField({ label, value, onChange, error }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const cur = /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : today();
  const { y, m, d } = parts(cur);
  const Stepper = ({ name, text, field }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
      <Text style={{ color: t.muted, fontSize: SIZE.small, width: 56 }}>{name}</Text>
      <Button kind="secondary" icon="remove" title="" accessibilityLabel={`${name} earlier`} onPress={() => onChange(step(cur, field, -1))} style={{ width: 56, paddingHorizontal: 0 }} />
      <Text accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center', color: t.ink, fontSize: SIZE.h2, fontWeight: '700' }}>{text}</Text>
      <Button kind="secondary" icon="add" title="" accessibilityLabel={`${name} later`} onPress={() => onChange(step(cur, field, 1))} style={{ width: 56, paddingHorizontal: 0 }} />
    </View>
  );
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={{ color: t.text, fontWeight: '600', fontSize: SIZE.label, marginBottom: 4 }}>{label}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? 'Date'}: ${fmtDate(cur)}`} accessibilityHint="Opens a date chooser" onPress={() => setOpen(true)}
        style={{ minHeight: MIN_TAP + 4, borderWidth: error ? 2 : 1, borderColor: error ? t.danger : t.border, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.surface }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: t.ink, fontSize: SIZE.input }}>{fmtDate(cur)}</Text>
          <Icon name="calendar" size={22} color={t.muted} />
        </View>
      </Pressable>
      {error ? <Text style={{ color: t.danger, fontSize: SIZE.small, marginTop: 3, fontWeight: '600' }}>{'\u26A0 '}{error}</Text> : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: 14 }}>
          <ScrollView>
            <Text accessibilityRole="header" style={{ color: t.ink, fontSize: SIZE.h2, fontWeight: '700', marginBottom: 12 }}>{label ?? 'Date'}</Text>
            <Text style={{ color: t.ink, fontSize: SIZE.h1, fontWeight: '800', marginBottom: 14 }}>{fmtDate(cur)}</Text>
            <Cols>
              <Button kind="secondary" title="Today" onPress={() => onChange(today())} style={{ flex: 1, marginBottom: 8 }} />
              <Button kind="secondary" title="Yesterday" onPress={() => onChange(step(today(), 'day', -1))} style={{ flex: 1, marginBottom: 8 }} />
            </Cols>
            <Card style={{ marginTop: 8 }}>
              <Stepper name="Day" text={String(d)} field="day" />
              <Stepper name="Month" text={MONTHS[m - 1]} field="month" />
              <Stepper name="Year" text={String(y)} field="year" />
            </Card>
            <Button title="Done" icon="checkmark-circle" onPress={() => setOpen(false)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

/** Item picture, or - with no photo - a soft tinted square with the item's first letters (e.g. "TG"). */
export function ItemThumb({ image, name, size = 44, children }) {
  const t = useTheme();
  const letters = String(name ?? '?').trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('').toUpperCase() || '?';
  if (image) return children;
  return (
    <View accessible={false} importantForAccessibility="no" style={{ width: size, height: size, borderRadius: 10, backgroundColor: t.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: t.brand, fontWeight: '800', fontSize: SIZE.small + 1 }}>{letters}</Text>
    </View>
  );
}

export function Card({ children, style }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12 }, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, style, small, accessibilityLabel, icon }) {
  const t = useTheme();
  const primary = kind === 'primary';
  const off = Boolean(disabled);
  const fg = off ? t.disabledText : primary ? t.onBrand : kind === 'danger' ? t.danger : t.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} onPress={onPress} disabled={disabled || busy}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }} {...hit}
      style={({ pressed }) => [{
        minHeight: MIN_TAP, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
        backgroundColor: off ? t.disabledBg : primary ? t.brand : t.surface, borderWidth: kind === 'primary' && !off ? 1 : kind === 'danger' ? 2 : 1.5,
        borderColor: off ? t.disabledBg : primary ? t.brand : kind === 'danger' ? t.danger : t.border, borderStyle: 'solid',
        opacity: pressed ? 0.8 : 1,
      }, style]}>
      {busy ? <ActivityIndicator color={primary ? t.onBrand : t.brand} />
        : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {icon ? <Icon name={icon} size={small ? 20 : 24} color={fg} /> : null}
            <Text style={{ color: fg, fontWeight: '700', fontSize: small ? SIZE.small + 1 : SIZE.body, textAlign: 'center', flexShrink: 1 }}>{title}</Text>
          </View>)}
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

export function Row({ title, subtitle, right, onPress, danger, last, icon, tone, dense }) {
  const t = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: dense ? 6 : 12, minHeight: dense ? MIN_TAP : MIN_TAP + 4, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: t.line, gap: 12 }}>
      {icon ? <IconBadge name={icon} tone={danger ? 'danger' : tone} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? t.danger : t.ink, fontSize: SIZE.body, fontWeight: '600' }}>{title}</Text>
        {subtitle ? <Text style={{ color: t.muted, fontSize: SIZE.small }}>{subtitle}</Text> : null}
      </View>
      {right === '›' ? <Icon name="chevron-forward" size={22} color={t.muted} />
        : typeof right === 'string' ? <Text importantForAccessibility="no" style={{ color: t.ink, fontWeight: '600', fontSize: SIZE.body, fontVariant: ['tabular-nums'] }}>{right}</Text> : right}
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

export function Chips({ options, value, onChange, scroll }) {
  const t = useTheme();
  const Wrap = scroll ? ScrollView : View;
  const wrapProps = scroll ? { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { gap: 8, paddingRight: 8 }, style: { flexGrow: 0, marginBottom: 12 } } : { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 } };
  return (
    <Wrap {...wrapProps}>
      {options.map(([k, label]) => {
        const active = k === value;
        return (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: active, checked: active }}
            style={{ minHeight: MIN_TAP, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: active ? 2 : 1, borderColor: active ? t.brand : t.border, backgroundColor: active ? t.brand : t.surface }}>
            <Text style={{ color: active ? t.onBrand : t.text, fontWeight: '600', fontSize: SIZE.small + 1 }}>{active ? '\u2713 ' : ''}{label}</Text>
          </Pressable>
        );
      })}
    </Wrap>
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
          <Icon name="chevron-down" size={22} color={t.muted} style={{ marginLeft: 8 }} />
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
