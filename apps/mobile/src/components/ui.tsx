import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { brand, useColors } from '../theme';

export function Screen({ children, header }: { children: ReactNode; header?: ReactNode }) {
  const c = useColors();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {header}
      <View style={{ paddingHorizontal: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>{children}</View>
    </ScrollView>
  );
}

/** Faixa colorida do topo (vermelho-pista na rua, verde no trail). */
export function Band({ trail, kicker, title, sub }: { trail?: boolean; kicker?: string; title: string; sub?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: trail ? brand.trail : brand.red, paddingTop: insets.top + 18, paddingBottom: 26, paddingHorizontal: 16 }}>
      <View style={{ maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {kicker ? <Text style={s.bandSm}>{kicker}</Text> : null}
        <Text style={s.bandTitle}>{title}</Text>
        {sub ? <Text style={s.bandSm}>{sub}</Text> : null}
      </View>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 18, marginTop: 16 }, style]}>{children}</View>;
}

export function H({ children, size = 22 }: { children: ReactNode; size?: number }) {
  const c = useColors();
  return <Text style={{ color: c.ink, fontSize: size, fontWeight: '700', lineHeight: size * 1.15 }}>{children}</Text>;
}
export function P({ children, muted, small, style }: { children: ReactNode; muted?: boolean; small?: boolean; style?: object }) {
  const c = useColors();
  return <Text style={[{ color: muted ? c.muted : c.ink, fontSize: small ? 14 : 16, lineHeight: small ? 20 : 23 }, style]}>{children}</Text>;
}

export function Btn({ label, onPress, kind = 'default', disabled, style }: { label: string; onPress: () => void; kind?: 'primary' | 'default' | 'ghost'; disabled?: boolean; style?: ViewStyle }) {
  const c = useColors();
  const bg = kind === 'primary' ? brand.red : kind === 'ghost' ? 'transparent' : c.card;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [{ minHeight: 46, paddingHorizontal: 18, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: bg, borderWidth: 1, borderColor: kind === 'primary' ? brand.red : c.line, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      <Text style={{ color: kind === 'primary' ? '#fff' : c.ink, fontWeight: '600', fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

export function Chips<T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T | T[]; onChange: (v: T) => void }) {
  const c = useColors();
  const isOn = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([v, l]) => (
        <Pressable key={String(v)} accessibilityRole="button" accessibilityState={{ selected: isOn(v) }} onPress={() => onChange(v)}
          style={{ minHeight: 44, minWidth: 52, paddingHorizontal: 14, borderRadius: 99, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: isOn(v) ? c.ink : c.line, backgroundColor: isOn(v) ? c.ink : c.card }}>
          <Text style={{ color: isOn(v) ? c.bg : c.ink, fontWeight: '600' }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={{ color: c.ink, fontWeight: '600', marginTop: 16, marginBottom: 6, fontSize: 16 }}>{children}</Text>;
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor={c.muted} {...props}
        style={{ minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, color: c.ink, paddingHorizontal: 12, fontSize: 16 }} />
      {hint ? <P muted small style={{ marginTop: 4 }}>{hint}</P> : null}
    </View>
  );
}

export function Notice({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'injury' }) {
  const c = useColors();
  return <View style={{ borderLeftWidth: 4, borderLeftColor: tone === 'warn' ? brand.warn : brand.red, backgroundColor: c.warnBg, padding: 12, borderRadius: 10, marginTop: 12 }}>{typeof children === 'string' ? <P small>{children}</P> : children}</View>;
}

const TAGS = { easy: 'Leve', quality: 'Qualidade', long: 'Longão', race: 'Prova' } as const;
export function Tag({ type }: { type: keyof typeof TAGS }) {
  const c = useColors();
  const color = type === 'easy' ? brand.ok : type === 'long' ? '#5a54c4' : type === 'race' ? '#fff' : c.accentText;
  return <Text style={{ alignSelf: 'flex-start', fontSize: 13, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, overflow: 'hidden', color, backgroundColor: type === 'race' ? brand.red : c.bg }}>{TAGS[type]}</Text>;
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, style]}>{children}</View>;
}

const s = StyleSheet.create({
  bandSm: { color: '#fff', opacity: 0.92, fontSize: 15, marginTop: 4 },
  bandTitle: { color: '#fff', fontSize: 38, fontWeight: '800', lineHeight: 42, marginTop: 2 },
});

/** Dois campos lado a lado com as caixas alinhadas, mesmo quando um rótulo quebra em duas linhas. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>{children}</View>;
}
