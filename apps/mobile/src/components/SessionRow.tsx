import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { addDays, DAY_SHORT, parseDate, TERRAIN_LABEL, weekday, type Session, type Week } from '@tvc/engine';
import { c, f, n1, typeColor } from '../theme';
import { Icon } from './Icon';

export function statusOf(s: Session, today: string) {
  return s.status !== 'pending' ? s.status : s.date < today ? 'missed' : 'pending';
}

export function StatusMark({ status }: { status: string }) {
  if (status === 'done') return <View accessibilityLabel="feito" style={{ width: 24, height: 24, borderRadius: 99, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color={c.accentInk} strokeWidth={3} /></View>;
  if (status === 'skipped') return <View accessibilityLabel="não feito" style={{ width: 24, height: 24, borderRadius: 99, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.danger, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={12} color={c.danger} strokeWidth={2.6} /></View>;
  return <View accessibilityLabel={status === 'missed' ? 'não registrado' : 'pendente'} style={{ width: 24, height: 24, borderRadius: 99, borderWidth: 1.5, borderColor: status === 'missed' ? c.faint : '#3A4350', borderStyle: status === 'missed' ? 'dashed' : 'solid' }} />;
}

/** Linha compacta de treino: barra colorida pelo tipo, título, detalhes e status */
export function SessionRow({ s, today, showDay = true }: { s: Session; today: string; showDay?: boolean }) {
  const st = statusOf(s, today);
  const isToday = s.date === today;
  const detail = [`${n1(s.km)} km`, s.dplus ? `${s.dplus} m D+` : '', (s.status === 'done' && s.realTerrain) ? `feito na ${TERRAIN_LABEL[s.realTerrain].toLowerCase()}` : s.terrain ? TERRAIN_LABEL[s.terrain].toLowerCase() : '', s.moved ? 'remarcado' : '', st === 'missed' ? 'não registrado' : ''].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/session/${encodeURIComponent(s.id)}`)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
      {showDay ? <Text style={{ width: 34, fontFamily: isToday ? f.semi : f.body, fontSize: 12, color: isToday ? c.ink : c.muted }}>{DAY_SHORT[weekday(s.date)]}</Text> : null}
      <View style={{ width: 4, height: 30, borderRadius: 4, backgroundColor: typeColor[s.type] }} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: isToday ? f.semi : f.medium, fontSize: 15, color: st === 'skipped' ? c.muted : c.ink, textDecorationLine: st === 'skipped' ? 'line-through' : 'none' }}>{s.title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>{detail}</Text>
      </View>
      <StatusMark status={st} />
    </Pressable>
  );
}

/** Faixa da semana (S T Q Q S S D) com o status de cada dia */
export function WeekStrip({ week, today }: { week: Week; today: string }) {
  const letters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {letters.map((l, i) => {
        const date = addDays(week.start, i);
        const s = week.sessions.find(x => x.date === date);
        const st = s ? statusOf(s, today) : 'rest';
        const isToday = date === today;
        const day = parseDate(date).getDate();
        let style: object = { borderWidth: 1, borderColor: c.line };
        let content = <Text style={{ fontFamily: f.medium, fontSize: 12, color: st === 'rest' ? c.faint : c.muted }}>{day}</Text>;
        if (st === 'done') { style = { backgroundColor: c.accent }; content = <Icon name="check" size={14} color={c.accentInk} strokeWidth={3} />; }
        if (st === 'skipped' || st === 'missed') { style = { borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.danger }; content = <Icon name="close" size={12} color={c.danger} strokeWidth={2.6} />; }
        if (s && st === 'pending') style = { borderWidth: 1, borderColor: '#3A4350', backgroundColor: c.raised };
        if (isToday && st !== 'done') { style = { borderWidth: 2, borderColor: c.accent }; content = <Text style={{ fontFamily: f.semi, fontSize: 12, color: c.ink }}>{day}</Text>; }
        return (
          <Pressable key={i} disabled={!s} onPress={() => s && router.push(`/session/${encodeURIComponent(s.id)}`)}
            accessibilityRole={s ? 'button' : undefined} accessibilityLabel={`${day}: ${s ? `${s.title}, abrir treino` : 'descanso'}`}
            hitSlop={4} style={({ pressed }) => ({ alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ fontFamily: isToday ? f.semi : f.body, fontSize: 11, color: isToday ? c.ink : c.muted }}>{l}</Text>
            <View style={[{ width: 32, height: 32, borderRadius: 99, alignItems: 'center', justifyContent: 'center' }, style]}>{content}</View>
          </Pressable>
        );
      })}
    </View>
  );
}
