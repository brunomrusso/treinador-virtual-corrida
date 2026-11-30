import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Session } from '@tvc/engine';
import { c, f } from '../theme';

/** Perfil de altimetria ilustrativo (o formato é gerado; a subida total é a do treino). */
export function ElevationProfile({ session, height = 64 }: { session: Session; height?: number }) {
  const [w, setW] = useState(0);
  const n = 18;
  let seed = [...session.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) % 1000) / 1000;
  const steep = Math.min(1, session.dplus / Math.max(1, session.km * 60));
  const ys = Array.from({ length: n + 1 }, (_, i) => {
    const base = Math.sin((i / n) * Math.PI * (1.5 + steep)) * 0.35 + 0.5;
    return Math.max(0.08, Math.min(0.95, base + (rnd() - 0.5) * 0.35 * (0.4 + steep)));
  });
  const pts = ys.map((y, i) => `${(i / n) * w},${height - y * (height - 6)}`);
  const line = `M${pts.join(' L')}`;
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={`Perfil de altimetria ilustrativo, ${session.dplus} metros de subida`}>
      {w ? (
        <Svg width={w} height={height}>
          <Path d={`${line} L${w},${height} L0,${height} Z`} fill="#1C2A12" />
          <Path d={line} fill="none" stroke={c.accent} strokeWidth={2} strokeLinejoin="round" />
        </Svg>
      ) : <View style={{ height }} />}
    </View>
  );
}

interface Block { flex: number; level: number; color: string }

/** Estrutura do treino: barras com largura ~ duração e altura ~ intensidade. Lida a partir dos passos. */
export function workoutBlocks(s: Session): Block[] {
  if (s.type !== 'quality') {
    const color = s.type === 'long' ? c.long : s.type === 'race' ? c.accent : c.easy;
    return [{ flex: 1, level: s.type === 'race' ? 0.85 : s.type === 'long' ? 0.45 : 0.3, color }];
  }
  const main = s.steps.find(x => /\d+\s*×/.test(x)) ?? '';
  const reps = Math.min(12, Number(main.match(/(\d+)\s*×/)?.[1] ?? 1));
  const blocks: Block[] = [{ flex: 3, level: 0.28, color: c.easy }];
  if (reps > 1) for (let i = 0; i < reps; i++) {
    blocks.push({ flex: 1, level: 0.92, color: c.hard });
    if (i < reps - 1) blocks.push({ flex: 0.6, level: 0.4, color: c.mid });
  }
  else blocks.push({ flex: 5, level: 0.8, color: c.hard });
  blocks.push({ flex: 2.2, level: 0.22, color: c.easy });
  return blocks;
}

export function IntensityChart({ session, height = 72 }: { session: Session; height?: number }) {
  const blocks = workoutBlocks(session);
  return (
    <View style={{ gap: 10 }}>
      <View accessible accessibilityLabel="Estrutura do treino por intensidade" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height }}>
        {blocks.map((b, i) => <View key={i} style={{ flex: b.flex, height: `${b.level * 100}%`, backgroundColor: b.color, borderRadius: 4 }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
        {[[c.easy, 'Leve'], [c.mid, 'Recuperação'], [c.hard, 'Forte']].filter(([col]) => blocks.some(b => b.color === col)).map(([col, l]) => (
          <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: col }} />
            <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 11 }}>{l}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Barras de volume semanal do ciclo */
export function VolumeBars({ weeks, currentIndex, released, onPress }: { weeks: { i: number; target: number }[]; currentIndex: number | null; released: (i: number) => boolean; onPress?: (i: number) => void }) {
  const max = Math.max(1, ...weeks.map(w => w.target));
  return (
    <View accessible accessibilityLabel="Volume planejado por semana" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 110 }}>
      {weeks.map(w => {
        const cur = w.i === currentIndex, rel = released(w.i);
        return (
          <Pressable key={w.i} accessibilityLabel={`Semana ${w.i + 1}: ${w.target} km`} onPress={() => onPress?.(w.i)}
            style={{ flex: 1, height: `${Math.max(4, (w.target / max) * 100)}%`, borderRadius: 3,
              backgroundColor: cur ? c.accent : rel ? '#3A4350' : 'transparent', borderWidth: rel || cur ? 0 : 1, borderStyle: 'dashed', borderColor: '#3A4350' }} />
        );
      })}
    </View>
  );
}

/** Planejado × feito por semana: contorno = planejado, preenchido = feito. */
export function DoneVsPlannedBars({ weeks, height = 120 }: { weeks: { i: number; planned: number; done: number; complete: boolean; current: boolean; paused: boolean }[]; height?: number }) {
  const max = Math.max(1, ...weeks.map(w => Math.max(w.planned, w.done)));
  return (
    <View style={{ gap: 6 }}>
      <View accessible accessibilityLabel="Quilômetros planejados e feitos por semana" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height }}>
        {weeks.map(w => (
          <View key={w.i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{ height: `${Math.max(3, (w.planned / max) * 100)}%`, borderRadius: 3, borderWidth: 1, borderColor: w.paused ? c.lineSoft : '#3A4350', borderStyle: w.paused ? 'dashed' : 'solid' }} />
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(Math.min(w.done, max) / max) * 100}%`, borderRadius: 3,
              backgroundColor: w.current ? c.accent : w.complete ? c.easy : c.mid, opacity: w.current ? 1 : 0.9 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {weeks.map(w => <Text key={w.i} numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontSize: 10, fontFamily: w.current ? f.semi : f.body, color: w.current ? c.ink : c.faint }}>{weeks.length > 12 && w.i % 2 ? '' : w.i + 1}</Text>)}
      </View>
    </View>
  );
}
