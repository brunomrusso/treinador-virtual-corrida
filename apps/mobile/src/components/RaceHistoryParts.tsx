import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { achievements, fmtRaceTime, progression, RACE_CATEGORIES, raceCategory, type RaceCategory, type RaceResult } from '@tvc/engine';
import { c, f } from '../theme';
import { Card, Display, Row, T } from './ui';

const ROAD: RaceCategory[] = ['5k', '10k', '21k', '42k'];
const ddmmyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;

/**
 * Evolução numa distância de rua: um ponto por prova (tempo), mais rápido em cima,
 * com a linha do recorde (degraus) e destaque nas provas em que bateu recorde.
 */
export function ProgressionCard({ results }: { results: RaceResult[] }) {
  const cats = ROAD.filter(cat => results.filter(r => raceCategory(r) === cat && r.timeSec).length >= 2);
  const [cat, setCat] = useState<RaceCategory | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [w, setW] = useState(0);
  if (!cats.length) return null;
  const cur = cat && cats.includes(cat) ? cat : cats[cats.length - 1];
  const pts = progression(results, cur);
  const H = 150, padX = 16, padTop = 14, padBot = 14;
  const min = Math.min(...pts.map(p => p.timeSec)), max = Math.max(...pts.map(p => p.timeSec));
  const span = Math.max(60, max - min);
  const x = (i: number) => padX + (pts.length === 1 ? (w - 2 * padX) / 2 : (i * (w - 2 * padX)) / (pts.length - 1));
  const y = (t: number) => padTop + ((t - (min - span * 0.08)) / (span * 1.16)) * (H - padTop - padBot);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.timeSec).toFixed(1)}`).join(' ');
  // Degraus do recorde: horizontal até a próxima prova, desce quando bate
  const step = pts.map((p, i) => `${i ? `L${x(i).toFixed(1)},${y(pts[i - 1].best).toFixed(1)} ` : 'M'}${x(i).toFixed(1)},${y(p.best).toFixed(1)}`).join(' ');
  const s = pts.find(p => p.id === sel) ?? pts[pts.length - 1];
  const first = pts[0], last = pts[pts.length - 1];
  const delta = first.timeSec - Math.min(...pts.map(p => p.timeSec));
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Display size={17}>Sua evolução</Display>
          <T muted size={12}>{pts.length} provas{delta > 0 ? ` · ${fmtRaceTime(delta)} mais rápido que na primeira` : ''}</T>
        </View>
      </Row>
      {cats.length > 1 ? (
        <Row style={{ gap: 6 }}>
          {cats.map(id => (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === cur }} onPress={() => { setCat(id); setSel(null); }}
              style={{ paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: 'center', borderWidth: 1, borderColor: id === cur ? c.accent : c.line }}>
              <Text style={{ fontFamily: id === cur ? f.semi : f.medium, fontSize: 12, color: id === cur ? c.accent : c.ink }}>{RACE_CATEGORIES.find(x => x.id === id)!.label}</Text>
            </Pressable>
          ))}
        </Row>
      ) : null}
      <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: H }}>
        {w ? (
          <Svg width={w} height={H}>
            <Line x1={padX} x2={w - padX} y1={y(last.best)} y2={y(last.best)} stroke={c.accent} strokeOpacity={0.25} strokeDasharray="4 4" />
            <Path d={step} stroke={c.accent} strokeOpacity={0.5} strokeWidth={1.5} fill="none" />
            <Path d={line} stroke={c.muted} strokeWidth={1.5} fill="none" />
            {pts.map((p, i) => (
              <Circle key={p.id} cx={x(i)} cy={y(p.timeSec)} r={p.id === s.id ? 7 : 5} fill={p.pr ? c.accent : c.surface} stroke={p.pr ? c.accent : c.muted} strokeWidth={2} />
            ))}
          </Svg>
        ) : null}
        {/* Escala: o mais rápido em cima, o mais lento embaixo */}
        {w ? <>
          <Text style={{ position: 'absolute', right: 0, top: y(min) - 16, fontFamily: f.body, fontSize: 10, color: c.muted }}>{fmtRaceTime(min)}</Text>
          {max > min ? <Text style={{ position: 'absolute', right: 0, top: y(max) + 6, fontFamily: f.body, fontSize: 10, color: c.muted }}>{fmtRaceTime(max)}</Text> : null}
        </> : null}
        {/* Áreas de toque maiores que os pontos */}
        {w ? pts.map((p, i) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}: ${fmtRaceTime(p.timeSec)}`} onPress={() => setSel(p.id)}
            style={{ position: 'absolute', left: x(i) - 18, top: y(p.timeSec) - 18, width: 36, height: 36 }} />
        )) : null}
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <T muted size={11}>{first.date.slice(0, 4)}</T>
        <T muted size={11}>{last.date.slice(0, 4)}</T>
      </Row>
      <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.surface2, gap: 2 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T size={13} weight="semi" numberOfLines={1} style={{ flex: 1 }}>{s.name}</T>
          <Text style={{ fontFamily: f.display, fontSize: 16, color: s.pr ? c.accent : c.ink }}>{fmtRaceTime(s.timeSec)}</Text>
        </Row>
        <T muted size={11}>{ddmmyy(s.date)}{s.pr ? ' · recorde na época' : s.timeSec > s.best ? ` · ${fmtRaceTime(s.timeSec - s.best)} acima do recorde` : ''}</T>
      </View>
      <Row style={{ gap: 14 }}>
        <Row style={{ gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} /><T muted size={11}>bateu recorde</T></Row>
        <Row style={{ gap: 5 }}><View style={{ width: 14, height: 0, borderTopWidth: 1.5, borderColor: c.accent, opacity: 0.6 }} /><T muted size={11}>recorde ao longo do tempo</T></Row>
      </Row>
    </Card>
  );
}

/** Conquistas: as feitas primeiro (coloridas); as que faltam, apagadas com o progresso. */
export function AchievementsCard({ results }: { results: RaceResult[] }) {
  const [all, setAll] = useState(false);
  const list = achievements(results).sort((a, b) => Number(b.done) - Number(a.done));
  const done = list.filter(a => a.done).length;
  const shown = all ? list : list.slice(0, 6);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Display size={17}>Conquistas</Display>
        <T muted size={12}>{done} de {list.length}</T>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {shown.map(a => (
          <View key={a.id} accessibilityLabel={`${a.title}: ${a.done ? 'conquistada' : a.desc}`}
            style={{ width: '31%', alignItems: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1,
              borderColor: a.done ? c.accent : c.line, backgroundColor: a.done ? c.accentSoft : 'transparent', opacity: a.done ? 1 : 0.55 }}>
            <Text style={{ fontSize: 24 }}>{a.icon}</Text>
            <Text numberOfLines={2} style={{ fontFamily: f.semi, fontSize: 11, color: c.ink, textAlign: 'center' }}>{a.title}</Text>
            {!a.done && a.progress && a.progress.goal > 1 ? (
              <Text style={{ fontFamily: f.body, fontSize: 10, color: c.muted }}>{a.progress.cur.toLocaleString('pt-BR')}/{a.progress.goal.toLocaleString('pt-BR')}</Text>
            ) : null}
          </View>
        ))}
      </View>
      {list.length > 6 ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={{ alignSelf: 'center', paddingVertical: 4 }}>
          <T size={13} color={c.accent} weight="semi">{all ? 'Mostrar menos' : `Ver todas (${list.length})`}</T>
        </Pressable>
      ) : null}
    </Card>
  );
}
