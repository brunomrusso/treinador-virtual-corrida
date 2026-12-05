import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { achievements, fmtRaceTime, progression, RACE_CATEGORIES, raceCategory, type RaceCategory, type RaceResult } from '@tvc/engine';
import { c, f } from '../theme';
import { Card, Display, Row, T } from './ui';

const ROAD: RaceCategory[] = ['5k', '10k', '21k', '42k'];
const ddmmyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;

/** Curva suave monotônica (Fritsch–Carlson): passa pelos pontos sem "estourar" acima ou abaixo deles */
function smooth(pts: [number, number][]): string {
  const n = pts.length;
  if (n < 2) return '';
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const m = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (dx[i] || 1));
  const t = pts.map((_, i) => (i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/**
 * Evolução numa distância de rua: curva suave com área em degradê, mais rápido em cima,
 * linha tracejada no recorde atual e destaque nas provas em que bateu recorde. Toque num ponto para ver a prova.
 */
export function ProgressionCard({ results }: { results: RaceResult[] }) {
  const cats = ROAD.filter(cat => results.filter(r => raceCategory(r) === cat && r.timeSec).length >= 2);
  const [cat, setCat] = useState<RaceCategory | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [w, setW] = useState(0);
  if (!cats.length) return null;
  const cur = cat && cats.includes(cat) ? cat : cats[cats.length - 1];
  const pts = progression(results, cur);
  const H = 170, padX = 22, padTop = 28, padBot = 26;
  const min = Math.min(...pts.map(p => p.timeSec)), max = Math.max(...pts.map(p => p.timeSec));
  const span = Math.max(60, max - min);
  const x = (i: number) => padX + (pts.length === 1 ? (w - 2 * padX) / 2 : (i * (w - 2 * padX)) / (pts.length - 1));
  const y = (t: number) => padTop + ((t - min) / span) * (H - padTop - padBot);
  const xy = pts.map((p, i) => [x(i), y(p.timeSec)] as [number, number]);
  const curve = smooth(xy);
  const area = `${curve} L${xy[xy.length - 1][0].toFixed(1)},${H} L${xy[0][0].toFixed(1)},${H} Z`;
  const s = pts.find(p => p.id === sel) ?? pts[pts.length - 1];
  const si = pts.indexOf(s);
  const first = pts[0];
  const best = Math.min(...pts.map(p => p.timeSec));
  const delta = first.timeSec - best;
  const yearsLabel = pts.length <= 8;
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Display size={17}>Sua evolução</Display>
        <T muted size={12}>{pts.length} provas{delta > 0 ? ` · ${fmtRaceTime(delta)} mais rápido que na primeira` : ''}</T>
      </View>
      {cats.length > 1 ? (
        <Row style={{ gap: 6 }}>
          {cats.map(id => (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === cur }} onPress={() => { setCat(id); setSel(null); }}
              style={{ paddingHorizontal: 12, height: 28, borderRadius: 14, justifyContent: 'center', backgroundColor: id === cur ? c.accent : 'transparent', borderWidth: 1, borderColor: id === cur ? c.accent : c.line }}>
              <Text style={{ fontFamily: f.semi, fontSize: 12, color: id === cur ? c.accentInk : c.muted }}>{RACE_CATEGORIES.find(x => x.id === id)!.label}</Text>
            </Pressable>
          ))}
        </Row>
      ) : null}

      {/* Prova selecionada */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={13} weight="semi" numberOfLines={1}>{s.name}</T>
          <T muted size={11}>{ddmmyy(s.date)}{s.pr ? ' · bateu o recorde' : s.timeSec > s.best ? ` · +${fmtRaceTime(s.timeSec - s.best)} do recorde` : ''}</T>
        </View>
        <Text style={{ fontFamily: f.display, fontSize: 24, color: s.pr ? c.accent : c.ink }}>{fmtRaceTime(s.timeSec)}</Text>
      </Row>

      <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: H, marginHorizontal: -4 }}>
        {w ? (
          <Svg width={w} height={H}>
            <Defs>
              <LinearGradient id="evo" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.accent} stopOpacity={0.28} />
                <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {/* Recorde atual */}
            <Line x1={0} x2={w} y1={y(best)} y2={y(best)} stroke={c.accent} strokeOpacity={0.35} strokeDasharray="2 5" strokeLinecap="round" />
            {/* Guia vertical da prova selecionada */}
            <Line x1={xy[si][0]} x2={xy[si][0]} y1={xy[si][1]} y2={H - padBot + 6} stroke={c.muted} strokeOpacity={0.35} strokeDasharray="2 4" strokeLinecap="round" />
            <Path d={area} fill="url(#evo)" />
            <Path d={curve} stroke={c.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {pts.map((p, i) => (
              <G key={p.id}>
                {p.id === s.id ? <Circle cx={xy[i][0]} cy={xy[i][1]} r={11} fill={c.accent} fillOpacity={0.18} /> : null}
                <Circle cx={xy[i][0]} cy={xy[i][1]} r={p.id === s.id ? 6 : 4.5} fill={p.pr ? c.accent : c.bg} stroke={c.accent} strokeWidth={2} />
              </G>
            ))}
          </Svg>
        ) : null}
        {w ? <Text style={{ position: 'absolute', left: 4, top: y(best) - 18, fontFamily: f.semi, fontSize: 10, color: c.accent, opacity: 0.8 }}>recorde {fmtRaceTime(best)}</Text> : null}
        {/* Anos embaixo de cada ponto */}
        {w && yearsLabel ? pts.map((p, i) => (
          <Text key={`y${p.id}`} style={{ position: 'absolute', top: H - 16, left: xy[i][0] - 16, width: 32, textAlign: 'center', fontFamily: p.id === s.id ? f.semi : f.body, fontSize: 10, color: p.id === s.id ? c.ink : c.muted }}>{`'${p.date.slice(2, 4)}`}</Text>
        )) : null}
        {/* Áreas de toque maiores que os pontos */}
        {w ? pts.map((p, i) => (
          <Pressable key={`t${p.id}`} accessibilityRole="button" accessibilityLabel={`${p.name}: ${fmtRaceTime(p.timeSec)}`} onPress={() => setSel(p.id)}
            style={{ position: 'absolute', left: xy[i][0] - 20, top: 0, width: 40, height: H }} />
        )) : null}
      </View>
    </Card>
  );
}

/** Conquistas: selo monocromático (sigla dentro do círculo); feitas em verde, as que faltam apagadas com o progresso. */
export function AchievementsCard({ results }: { results: RaceResult[] }) {
  const [all, setAll] = useState(false);
  const list = achievements(results).sort((a, b) => Number(b.done) - Number(a.done));
  const done = list.filter(a => a.done).length;
  const shown = all ? list : list.slice(0, 6);
  return (
    <Card style={{ gap: 14 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Display size={17}>Conquistas</Display>
        <T muted size={12}>{done} de {list.length}</T>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 }}>
        {shown.map(a => {
          const pct = a.progress && a.progress.goal > 1 ? a.progress.cur / a.progress.goal : null;
          return (
            <View key={a.id} accessibilityLabel={`${a.title}: ${a.done ? 'conquistada' : a.desc}`} style={{ width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
              <View style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
                borderWidth: a.done ? 2 : 1.5, borderColor: a.done ? c.accent : c.line, borderStyle: a.done ? 'solid' : 'dashed' }}>
                <Text style={{ fontFamily: f.display, fontSize: a.badge.length > 3 ? 13 : 16, color: a.done ? c.accent : c.muted, letterSpacing: -0.3 }}>{a.badge}</Text>
              </View>
              <Text numberOfLines={2} style={{ fontFamily: f.semi, fontSize: 11, color: a.done ? c.ink : c.muted, textAlign: 'center' }}>{a.title}</Text>
              {!a.done && pct != null ? (
                <View style={{ width: 44, height: 3, borderRadius: 2, backgroundColor: c.line, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(4, pct * 100)}%`, height: 3, backgroundColor: c.muted }} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {list.length > 6 ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={{ alignSelf: 'center', paddingVertical: 4 }}>
          <T size={13} color={c.accent} weight="semi">{all ? 'Mostrar menos' : `Ver todas (${list.length})`}</T>
        </Pressable>
      ) : null}
    </Card>
  );
}
