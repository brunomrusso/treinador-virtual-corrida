import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addDays, DAY_SHORT, parseDate, toISO, weekday, type ISODate } from '@tvc/engine';
import { c, f } from '../theme';
import { Icon } from './Icon';
import { Label } from './ui';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "sáb, 10 abr 2027" */
export const fmtDateLong = (s: ISODate) => { const d = parseDate(s); return `${DAY_SHORT[weekday(s)].toLowerCase()}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`; };

/**
 * Campo de data com calendário: toca no campo, abre o mês, escolhe o dia.
 * Dias fora de [min, max] ficam apagados e não podem ser escolhidos.
 */
export function DateField({ label, value, onChange, min, max }: { label: string; value: ISODate | null; onChange: (d: ISODate) => void; min?: ISODate; max?: ISODate }) {
  const [open, setOpen] = useState(false);
  const base = parseDate(value ?? min ?? toISO(new Date()));
  const [month, setMonth] = useState({ y: base.getFullYear(), m: base.getMonth() });

  const first = toISO(new Date(month.y, month.m, 1, 12));
  const start = addDays(first, -weekday(first)); // segunda-feira da 1ª semana
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = [0, 1, 2, 3, 4, 5].map(w => days.slice(w * 7, w * 7 + 7)).filter(w => w.some(d => parseDate(d).getMonth() === month.m));
  const shift = (n: number) => setMonth(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const today = toISO(new Date());

  // Sem flex: 1 aqui — numa coluna rolável isso encolhe o bloco e o calendário aberto passa por cima do resto
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <Label>{label}</Label>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? fmtDateLong(value) : 'escolher data'}`} onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: open ? c.accent : c.line, backgroundColor: c.surface, paddingHorizontal: 14 }}>
        <Icon name="calendar" size={18} color={value ? c.accent : c.muted} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: value ? f.medium : f.body, fontSize: 16, color: value ? c.ink : c.faint }}>{value ? fmtDateLong(value) : 'Escolher data'}</Text>
      </Pressable>

      {open ? (
        <View style={{ marginTop: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => shift(-1)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="back" size={18} />
            </Pressable>
            <Text style={{ fontFamily: f.displaySemi, fontSize: 16, color: c.ink }}>{MONTHS[month.m]} {month.y}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => shift(1)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', transform: [{ scaleX: -1 }] }}>
              <Icon name="back" size={18} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: f.medium, fontSize: 11, color: c.muted }}>{d}</Text>)}
          </View>
          {weeks.map((w, wi) => (
            <View key={wi} style={{ flexDirection: 'row' }}>
              {w.map(d => {
                const inMonth = parseDate(d).getMonth() === month.m;
                const disabled = (!!min && d < min) || (!!max && d > max);
                const selected = d === value;
                return (
                  <Pressable key={d} disabled={disabled || !inMonth} accessibilityRole="button" accessibilityState={{ selected, disabled }} accessibilityLabel={fmtDateLong(d)}
                    onPress={() => { onChange(d); setOpen(false); }}
                    style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 36, height: 36, borderRadius: 99, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: selected ? c.accent : 'transparent', borderWidth: d === today && !selected ? 1 : 0, borderColor: c.muted }}>
                      <Text style={{ fontFamily: selected ? f.semi : f.body, fontSize: 14, color: selected ? c.accentInk : !inMonth ? 'transparent' : disabled ? '#3A4350' : c.ink }}>
                        {parseDate(d).getDate()}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
