import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { type HrBounds, type ProfilePoint, fmtPace, isStop, lapsAreUseful, lapTargets, splitPace, splitSummary, type LapStatus, type Split } from '@tvc/engine';
import { stravaDetail, type ActivityDetail } from '../lib/strava';
import { ElevationChart, hasElevation, hasHr, HrChart } from './ElevationChart';
import { c, f } from '../theme';
import { Card, Segmented } from './ui';

const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const fmtKm = (km: number) => (km >= 0.995 ? `${km.toFixed(Math.abs(km - Math.round(km)) < 0.05 ? 0 : 1)} km` : `${Math.round(km * 1000)} m`).replace('.', ',');

/**
 * Como foi cada km (e cada volta marcada no relógio): barra maior = mais rápido.
 * Verde-limão = mais rápido que a média, azul = na média, cinza = mais lento. Dados do Strava.
 */
export function SplitsChart({ activityIds, preferLaps, target, hrZones }: {
  activityIds: number[]; preferLaps?: boolean;
  /** faixa de ritmo da parte forte do treino, só quando o treino é guiado por ritmo (sem ela, nada de veredito) */
  target?: { fast: number; slow: number } | null;
  /** zonas de FC do atleta (para as faixas e o tempo em zona) */
  hrZones?: HrBounds | null;
}) {
  const [data, setData] = useState<ActivityDetail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [view, setView] = useState<'km' | 'laps'>('km');
  const [cursorIdx, setCursorIdx] = useState<number | null>(null);
  const cursor = { index: cursorIdx, onChange: setCursorIdx };
  const key = activityIds.join(',');

  useEffect(() => {
    let alive = true;
    setData(null); setFailed(null);
    Promise.all(activityIds.map(stravaDetail))
      .then(rs => {
        if (!alive) return;
        // várias atividades no mesmo treino: junta as parciais; a altimetria continua a distância da anterior
        let off = 0, toff = 0;
        const profile = rs.flatMap(r => {
          const p = r.profile.map(x => [x[0] + off, x[1] ?? null, x[2] ?? null, (x[3] ?? 0) + toff] as ProfilePoint);
          off += r.profile.at(-1)?.[0] ?? 0; toff += r.profile.at(-1)?.[3] ?? 0;
          return p;
        });
        const d = { splits: rs.flatMap(r => r.splits), laps: rs.flatMap(r => r.laps), profile };
        setData(d);
        if (preferLaps && lapsAreUseful(d.laps)) setView('laps');
      })
      .catch((e: any) => alive && setFailed(e?.message || 'erro desconhecido'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (failed) return (
    <Card><Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>
      Parciais indisponíveis: {/desconhecida|unknown/i.test(failed) ? 'a função "strava" no Supabase ainda é a versão antiga (publique de novo).' : failed}
    </Text></Card>
  );
  if (!data) return <Card><View style={{ paddingVertical: 8 }}><ActivityIndicator color={c.accent} /></View></Card>;
  const hasLaps = lapsAreUseful(data.laps);
  const isLaps = view === 'laps' && hasLaps;
  const list = isLaps ? data.laps : data.splits;
  const minKm = isLaps ? 0.1 : 0.3; // nas voltas, tiros curtos contam como "mais rápido"
  const sm = splitSummary(list, minKm);
  const elevation = <>
    {hasElevation(data.profile) ? <Card><ElevationChart profile={data.profile} cursor={cursor} /></Card> : null}
    {hasHr(data.profile) ? <Card><HrChart profile={data.profile} zones={hrZones} cursor={cursor} /></Card> : null}
  </>;
  if (!sm || list.length < 2) return data.splits.length || data.laps.length ? elevation
    : <Card><Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>Sem parciais para esta corrida (atividade sem GPS ou sem distância por km).</Text></Card>;
  // Nas voltas de um treino de qualidade: quais são os tiros e se ficaram no alvo
  const lt = isLaps && preferLaps ? lapTargets(list, target ?? null) : null;
  const judged = lt?.mode === 'pace';

  const showHr = list.some(s => s.hr), showElev = list.some(s => Math.abs(s.elev) >= 3);
  // barra: velocidade relativa entre a parcial mais lenta e a mais rápida (35%–100%), ignorando pedaços muito curtos
  const speeds = list.filter(s => s.km >= minKm).map(s => 1 / splitPace(s));
  const vMin = Math.min(...speeds), vMax = Math.max(...speeds);
  const width = (s: Split) => {
    const v = Math.min(vMax, Math.max(vMin, 1 / splitPace(s)));
    return 35 + (vMax > vMin ? ((v - vMin) / (vMax - vMin)) * 65 : 65);
  };
  const STATUS: Record<LapStatus, { color: string; text: string }> = {
    ok: { color: c.accent, text: '✓' }, fast: { color: c.mid, text: 'rápido' }, slow: { color: c.hard, text: 'lento' },
  };
  const tone = (s: Split, i: number) => {
    if (lt && judged) return lt.status[i] ? STATUS[lt.status[i]!].color : '#4A525E';
    if (lt) return lt.work[i] ? c.accent : '#4A525E';
    const d = (splitPace(s) - sm.avgPace) / sm.avgPace;
    return d < -0.02 ? c.accent : d > 0.03 ? '#4A525E' : c.easy;
  };
  const labelW = isLaps ? 78 : 44;

  return (
    <>
    {elevation}
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: f.semi, fontSize: 15, color: c.ink }}>{isLaps ? 'Voltas' : 'Parciais por km'}</Text>
        <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>média {fmtPace(sm.avgPace)}/km{sm.avgHr ? ` · ${sm.avgHr} bpm` : ''}</Text>
      </View>
      {hasLaps ? <Segmented options={[['km', 'Por km'], ['laps', `Voltas (${data.laps.length})`]]} value={view} onChange={setView} /> : null}
      {lt ? (
        <View style={{ gap: 2 }}>
          {judged ? <>
            <Text style={{ fontFamily: f.semi, fontSize: 14, color: lt.okCount === lt.workCount ? c.accent : c.ink }}>
              {lt.okCount} de {lt.workCount} tiros no ritmo-alvo
            </Text>
            <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>Alvo dos tiros: {fmtPace(target!.fast)}–{fmtPace(target!.slow)}/km (com 3% de folga).</Text>
          </> : <>
            <Text style={{ fontFamily: f.semi, fontSize: 14, color: c.ink }}>
              {lt.workCount} tiros · {fmtPace(lt.workFast)}–{fmtPace(lt.workSlow)}/km · média {fmtPace(lt.workAvg)}/km
            </Text>
            <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>
              Treino guiado por esforço, sem ritmo-alvo. {lt.spreadPct <= 6 ? `Tiros bem parecidos entre si (variação de ${lt.spreadPct}%).` : `Variação de ${lt.spreadPct}% entre o tiro mais rápido e o mais lento.`}
            </Text>
          </>}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 2 }}>
        <Text style={[head, { width: labelW }]}>{isLaps ? 'Volta' : 'Km'}</Text>
        <Text style={[head, { width: 40 }]}>Ritmo</Text>
        <View style={{ flex: 1 }} />
        {showHr ? <Text style={[head, { width: 32, textAlign: 'right' }]}>FC</Text> : null}
        {showElev ? <Text style={[head, { width: 40, textAlign: 'right' }]}>Desn.</Text> : null}
        {judged ? <Text style={[head, { width: 42, textAlign: 'right' }]}>Alvo</Text> : null}
      </View>

      {list.map((s, i) => {
        const best = !lt && i === sm.fastest;
        const stop = isLaps && isStop(s);
        const label = isLaps ? `${i + 1} · ${stop ? 'parado' : fmtKm(s.km)}` : s.km < 0.95 ? fmtKm(s.km) : String(i + 1);
        if (stop) return (
          <View key={i} accessible accessibilityLabel={`Volta ${i + 1}: parado por ${fmtClock(s.sec)}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 }}>
            <Text numberOfLines={1} style={{ width: labelW, fontFamily: f.body, fontSize: 12, color: c.muted }}>{label}</Text>
            <Text style={{ width: 40, fontFamily: f.medium, fontSize: 13, color: c.muted }}>{fmtClock(s.sec)}</Text>
            <View style={{ flex: 1, height: 12, justifyContent: 'center' }}>
              <View style={{ width: '100%', height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#4A525E' }} />
            </View>
            {showHr ? <Text style={{ width: 32, textAlign: 'right', fontFamily: f.body, fontSize: 12, color: c.muted }}>{s.hr ?? '—'}</Text> : null}
            {showElev ? <Text style={{ width: 40 }} /> : null}
            {judged ? <Text style={{ width: 42, textAlign: 'right', fontFamily: f.body, fontSize: 12, color: c.faint }}>—</Text> : null}
          </View>
        );
        return (
          <View key={i} accessible accessibilityLabel={`${isLaps ? 'Volta' : 'Quilômetro'} ${i + 1}: ${fmtPace(splitPace(s))} por km${s.hr ? `, ${s.hr} bpm` : ''}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 }}>
            <Text numberOfLines={1} style={{ width: labelW, fontFamily: f.body, fontSize: 12, color: c.muted }}>{label}</Text>
            <Text style={{ width: 40, fontFamily: best ? f.semi : f.medium, fontSize: 13, color: best ? c.accent : c.ink }}>{fmtPace(splitPace(s))}</Text>
            <View style={{ flex: 1, height: 12, justifyContent: 'center' }}>
              <View style={{ width: `${width(s)}%`, height: 12, borderRadius: 4, backgroundColor: tone(s, i) }} />
            </View>
            {showHr ? <Text style={{ width: 32, textAlign: 'right', fontFamily: f.body, fontSize: 12, color: c.muted }}>{s.hr ?? '—'}</Text> : null}
            {showElev ? <Text style={{ width: 40, textAlign: 'right', fontFamily: f.body, fontSize: 12, color: s.elev > 0 ? c.ink : c.muted }}>{s.elev > 0 ? `+${s.elev}` : s.elev}</Text> : null}
            {judged && lt ? <Text style={{ width: 42, textAlign: 'right', fontFamily: f.semi, fontSize: 12, color: lt.status[i] ? STATUS[lt.status[i]!].color : c.faint }}>{lt.status[i] ? STATUS[lt.status[i]!].text : '—'}</Text> : null}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 2 }}>
        {judged ? <>
          <Swatch color={c.accent} label="No alvo" />
          <Swatch color={c.mid} label="Rápido demais" />
          <Swatch color={c.hard} label="Lento demais" />
          <Swatch color="#4A525E" label="Recuperação / aquecimento" />
        </> : lt ? <>
          <Swatch color={c.accent} label="Tiro" />
          <Swatch color="#4A525E" label="Recuperação, aquecimento ou parada" />
        </> : <>
          <Swatch color={c.accent} label="Mais rápido que a média" />
          <Swatch color={c.easy} label="Na média" />
          <Swatch color="#4A525E" label="Mais lento" />
        </>}
      </View>
      {lt ? null : <Text style={{ fontFamily: f.body, fontSize: 11, color: c.faint }}>
        Mais rápido: {isLaps ? `volta ${sm.fastest + 1}` : `km ${sm.fastest + 1}`} ({fmtPace(sm.minPace)}/km) · mais lento: {isLaps ? `volta ${sm.slowest + 1}` : `km ${sm.slowest + 1}`} ({fmtPace(sm.maxPace)}/km)
      </Text>}
    </Card>
    </>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: color }} />
      <Text style={{ fontFamily: f.body, fontSize: 11, color: c.muted }}>{label}</Text>
    </View>
  );
}

const head = { fontFamily: f.body, fontSize: 11, color: c.faint } as const;
