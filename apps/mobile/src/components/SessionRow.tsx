import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { DAY_SHORT, parseDate, TERRAIN_LABEL, weekday, type Session } from '@tvc/engine';
import { brand, useColors } from '../theme';

export function statusOf(s: Session, today: string) {
  return s.status !== 'pending' ? s.status : s.date < today ? 'missed' : 'pending';
}

export function SessionRow({ s, today }: { s: Session; today: string }) {
  const c = useColors();
  const st = statusOf(s, today);
  const isToday = s.date === today;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/session/${encodeURIComponent(s.id)}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.line, minHeight: 56 }}>
      <DayBadge date={s.date} highlight={isToday} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16 }}>{s.title}</Text>
        <Text style={{ color: c.muted, fontSize: 14 }}>
          {s.km} km{s.dplus ? ` · ${s.dplus} m D+` : ''}{s.terrain ? ` · ${TERRAIN_LABEL[s.terrain].toLowerCase()}` : ''}{s.moved ? ' · remarcado' : ''}{st === 'missed' ? ' · não registrado' : ''}
        </Text>
      </View>
      <View accessibilityLabel={st} style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: st === 'missed' ? 'dashed' : 'solid',
        borderColor: st === 'done' ? brand.ok : st === 'skipped' ? brand.red : c.line, backgroundColor: st === 'done' ? brand.ok : 'transparent' }}>
        <Text style={{ color: st === 'done' ? '#fff' : brand.red, fontWeight: '700' }}>{st === 'done' ? '✓' : st === 'skipped' ? '✕' : ''}</Text>
      </View>
    </Pressable>
  );
}

export function RestRow({ date, today }: { date: string; today: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.line, minHeight: 56 }}>
      <DayBadge date={date} highlight={date === today} />
      <Text style={{ color: c.muted, fontSize: 16 }}>Descanso</Text>
    </View>
  );
}

function DayBadge({ date, highlight }: { date: string; highlight: boolean }) {
  const c = useColors();
  const color = highlight ? c.accentText : c.ink;
  return (
    <View style={{ width: 48, alignItems: 'center' }}>
      <Text style={{ color, fontWeight: '700', fontSize: 14 }}>{DAY_SHORT[weekday(date)]}</Text>
      <Text style={{ color, fontWeight: '800', fontSize: 22 }}>{parseDate(date).getDate()}</Text>
    </View>
  );
}
