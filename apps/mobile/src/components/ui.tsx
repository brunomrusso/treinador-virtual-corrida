import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c, f, typeColor, typeLabel } from '../theme';
import { Icon, type IconName } from './Icon';

/** Tela com rolagem, fundo grafite e respiro para a barra de status. `footer` fica fixo embaixo. */
export function Screen({ children, footer, padTop = true }: { children: ReactNode; footer?: ReactNode; padTop?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: padTop ? insets.top + 16 : 0, paddingBottom: footer ? 120 : 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingHorizontal: 20, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 16 }}>{children}</View>
      </ScrollView>
      {footer ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, paddingBottom: insets.bottom + 16, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.lineSoft }}>
          <View style={{ maxWidth: 560, width: '100%', alignSelf: 'center' }}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

export function Card({ children, style, highlight }: { children: ReactNode; style?: StyleProp<ViewStyle>; highlight?: boolean }) {
  return <View style={[{ backgroundColor: c.surface, borderColor: highlight ? c.accent : c.line, borderWidth: 1, borderRadius: 22, padding: 16, gap: 12 }, style]}>{children}</View>;
}

/** Títulos e números em Space Grotesk */
export function Display({ children, size = 26, color = c.ink, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontFamily: f.display, fontSize: size, color, letterSpacing: -size * 0.025, lineHeight: size * 1.1 }, style]}>{children}</Text>;
}
/** Texto corrido em Inter */
export function T({ children, muted, size = 15, weight = 'regular', color, style, numberOfLines }: { children: ReactNode; muted?: boolean; size?: number; weight?: 'regular' | 'medium' | 'semi'; color?: string; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const family = weight === 'semi' ? f.semi : weight === 'medium' ? f.medium : f.body;
  return <Text numberOfLines={numberOfLines} style={[{ fontFamily: family, fontSize: size, lineHeight: Math.round(size * 1.42), color: color ?? (muted ? c.muted : c.ink) }, style]}>{children}</Text>;
}
/** Cabeçalho padrão das abas: título no mesmo tamanho em todas, uma linha de contexto e (opcional) algo à direita. */
export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Display size={28} style={{ lineHeight: 32 }}>{title}</Display>
        {subtitle ? <T muted size={14}>{subtitle}</T> : null}
      </View>
      {right}
    </View>
  );
}

export function Kicker({ children, color = c.accent }: { children: ReactNode; color?: string }) {
  return <Text style={{ fontFamily: f.semi, fontSize: 12, letterSpacing: 0.6, color }}>{children}</Text>;
}

export function Btn({ label, onPress, kind = 'primary', disabled, style, icon, textColor }: { label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'ghost'; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: IconName; textColor?: string }) {
  const bg = kind === 'primary' ? c.accent : 'transparent';
  const fg = textColor ?? (kind === 'primary' ? c.accentInk : c.ink);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [{ minHeight: 52, paddingHorizontal: 18, borderRadius: 16, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: bg,
        borderWidth: kind === 'secondary' ? 1 : 0, borderColor: c.line, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }, style]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontFamily: kind === 'primary' ? f.semi : f.medium, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

export function IconBtn({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 12, backgroundColor: c.raised, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
      <Icon name={icon} size={18} />
    </Pressable>
  );
}

/** Opções em cartões (seleção única ou múltipla) */
export function Choice<V extends string | number>({ options, value, onChange, columns }: { options: [V, string][]; value: V | V[]; onChange: (v: V) => void; columns?: number }) {
  const on = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map(([v, l]) => (
        <Pressable key={String(v)} accessibilityRole="button" accessibilityState={{ selected: on(v) }} onPress={() => onChange(v)}
          style={{ flexGrow: 1, flexBasis: columns ? `${100 / columns - 3}%` : 'auto', minWidth: 44, minHeight: 46, paddingHorizontal: (columns ?? 0) >= 4 ? 4 : 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
            backgroundColor: on(v) ? c.accentSoft : c.surface, borderWidth: on(v) ? 1.5 : 1, borderColor: on(v) ? c.accent : c.line }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: c.ink, fontFamily: on(v) ? f.semi : f.medium, fontSize: (columns ?? 0) >= 5 ? 13 : 14, textAlign: 'center' }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** Compatibilidade com telas antigas */
export const Chips = Choice;

/** Controle segmentado (ex.: Trilha / Esteira / Rua) */
export function Segmented<V extends string>({ options, value, onChange }: { options: [V, string][]; value: V; onChange: (v: V) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: c.surface2, borderRadius: 14 }}>
      {options.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === value }} onPress={() => onChange(v)}
          style={{ flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: v === value ? c.ink : 'transparent' }}>
          <Text style={{ color: v === value ? c.bg : c.muted, fontFamily: v === value ? f.semi : f.medium, fontSize: 14 }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={{ color: c.ink, fontFamily: f.semi, fontSize: 13, marginBottom: 8 }}>{children}</Text>;
}

/** Campo com rótulo; `unit` mostra a unidade dentro da caixa e deixa o número grande */
export function Field({ label, hint, unit, ...props }: TextInputProps & { label: string; hint?: string; unit?: string }) {
  const big = !!unit;
  return (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 14 }}>
        <TextInput placeholderTextColor={c.faint} {...props}
          style={{ flex: 1, minWidth: 0, color: c.ink, fontFamily: big ? f.displaySemi : f.body, fontSize: big ? 20 : 16, paddingVertical: 12 }} />
        {unit ? <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 13 }}>{unit}</Text> : null}
      </View>
      {hint ? <T muted size={12} style={{ marginTop: 6 }}>{hint}</T> : null}
    </View>
  );
}

/** Dois campos lado a lado com as caixas alinhadas, mesmo quando um rótulo quebra em duas linhas. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>{children}</View>;
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} onPress={() => onChange(!value)}
      style={{ width: 52, height: 32, borderRadius: 99, backgroundColor: value ? c.accent : c.line, padding: 3, alignItems: value ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 26, height: 26, borderRadius: 99, backgroundColor: value ? c.bg : c.muted }} />
    </Pressable>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'injury' }) {
  const color = tone === 'injury' ? c.danger : tone === 'warn' ? c.warn : c.accent;
  return (
    <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, backgroundColor: tone === 'info' ? '#12161B' : tone === 'warn' ? c.warnBg : '#2A1418' }}>
      <Icon name="info" size={18} color={color} />
      <View style={{ flex: 1, gap: 8 }}>{typeof children === 'string' ? <T size={13} color="#C9D0D9">{children}</T> : children}</View>
    </View>
  );
}

export function Tag({ type }: { type: keyof typeof typeColor }) {
  return <Text style={{ alignSelf: 'flex-start', fontFamily: f.semi, fontSize: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, overflow: 'hidden', color: c.accentInk, backgroundColor: typeColor[type] }}>{typeLabel[type]}</Text>;
}

/** Cartão de número. Ocupa a altura toda da linha (cartões vizinhos ficam iguais); rótulo e valor em uma linha. */
export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={{ flex: 1, alignSelf: 'stretch', minWidth: 0, backgroundColor: c.surface2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, gap: 2, justifyContent: 'center' }}>
      <Text numberOfLines={1} style={{ fontFamily: f.body, fontSize: 11, lineHeight: 15, color: c.muted }}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: f.displaySemi, fontSize: 17, lineHeight: 22, color: c.ink }}>
        {value}{unit ? <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

/** Grade de cartões de número: até 3 por linha; com 4, fica 2 × 2 — todos do mesmo tamanho. */
export function StatGrid({ items }: { items: { label: string; value: string; unit?: string }[] }) {
  const perRow = items.length === 4 ? 2 : Math.min(3, items.length);
  const rows: typeof items[] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
          {r.map(it => <Stat key={it.label} {...it} />)}
          {r.length < perRow ? Array.from({ length: perRow - r.length }, (_, k) => <View key={`e${k}`} style={{ flex: 1 }} />) : null}
        </View>
      ))}
    </View>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <View style={{ height: 8, borderRadius: 99, backgroundColor: c.lineSoft, overflow: 'hidden' }}>
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(100, value * 100))}%`, backgroundColor: c.accent, borderRadius: 99 }} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

/** Caixa de marcar com texto (aceites, confirmações) */
export function Checkbox({ value, onChange, children }: { value: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 24, height: 24, marginTop: 1, borderRadius: 7, borderWidth: 1.5, borderColor: value ? c.accent : c.muted, backgroundColor: value ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {value ? <Icon name="check" size={15} color={c.accentInk} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

/** Link de texto dentro de um parágrafo */
export function TextLink({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  return <Text accessibilityRole="link" onPress={onPress} style={{ color: c.accent, fontFamily: f.semi, textDecorationLine: 'underline' }}>{children}</Text>;
}
