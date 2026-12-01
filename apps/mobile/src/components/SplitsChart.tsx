import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { fmtPace, lapsAreUseful, splitPace, splitSummary, type Split } from '@tvc/engine';
import { stravaDetail, type ActivityDetail } from '../lib/strava';
import { ElevationChart } from './ElevationChart';
import { c, f } from '../theme';
import { Segmented } from './ui';

const fmtKm = (km: number) => (km >= 0.995 ? `${km.toFixed(Math.abs(km - Math.round(km)) < 0.05 ? 0 : 1)} km` : `${Math.round(km * 1000)} m`).replace('.', ',');

/**
 * Como foi cada km (e cada volta marcada no relógio): barra maior = mais rápido.
 * Verde-limão = mais rápido que a média, azul = na média, cinza = mais lento. Dados do Strava.
 */
export function SplitsChart({ activityIds, preferLaps }: { activityIds: number[]; preferLaps?: boolean }) {
  const [data, setData] = useState<ActivityDetail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [view, setView] = useState<'km' | 'laps'>('km');
  const key = activityIds.join(',');

  useEffect(() => {
    let alive = true;
    setData(null); setFailed(null);
    Promise.all(activityIds.map(stravaDetail))
      .then(rs => {
        if (!alive) return;
        // várias atividades no mesmo treino: junta as parciais; a altimetria continua a distância da anterior
        let off = 0;
        const profile = rs.flatMap(r => { const p = r.profile.map(([km, a]) => [km + off, a] as [number, number]); off += r.profile.at(-1)?.[0] ?? 0; return p; });
        const d = { splits: rs.flatMap(r => r.splits), laps: rs.flatMap(r => r.laps), profile };
        setData(d);
        if (preferLaps && lapsAreUseful(d.laps)) setView('laps');
      })
      .catch((e: any) => alive && setFailed(e?.message || 'erro desconhecido'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (failed) return (
    <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>
      Parciais indisponíveis: {/desconhecida|unknown/i.test(failed) ? 'a função "strava" no Supabase ainda é a versão antiga (publique de novo).' : failed}
    </Text>
  );
  if (!data) return <View style={{ paddingVertical: 8 }}><ActivityIndicator color={c.accent} /></View>;
  const hasLaps = lapsAreUseful(data.laps);
  const isLaps = view === 'laps' && hasLaps;
  const list = isLaps ? data.laps : data.splits;
  const minKm = isLaps ? 0.1 : 0.3; // nas voltas, tiros curtos contam como "mais rápido"
  const sm = splitSummary(list, minKm);
  const elevation = <ElevationChart profile={data.profile} />;
  if (!sm || list.length < 2) return data.splits.length || data.laps.length ? elevation
    : <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>Sem parciais para esta corrida (atividade sem GPS ou sem distância por km).</Text>;

  const showHr = list.some(s => s.hr), showElev = list.some(s => Math.abs(s.elev) >= 3);
  // barra: velocidade relativa entre a parcial mais lenta e a mais rápida (35%–100%), ignorando pedaços muito curtos
  const speeds = list.filter(s => s.km >= minKm).map(s => 1 / splitPace(s));
  const vMin = Math.min(...speeds), vMax = Math.max(...speeds);
  const width = (s: Split) => {
    const v = Math.min(vMax, Math.max(vMin, 1 / splitPace(s)));
    return 35 + (vMax > vMin ? ((v - vMin) / (vMax - vMin)) * 65 : 65);
  };
  const tone = (s: Split) => {
    const d = (splitPace(s) - sm.avgPace) / sm.avgPace;
    return d < -0.02 ? c.accent : d > 0.03 ? '#4A525E' : c.easy;
  };
  const labelW = isLaps ? 78 : 44;

  return (
    <View style={{ gap: 18 }}>
    {elevation}
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: f.semi, fontSize: 15, color: c.ink }}>{isLaps ? 'Voltas' : 'Parciais por km'}</Text>
        <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>média {fmtPace(sm.avgPace)}/km{sm.avgHr ? ` · ${sm.avgHr} bpm` : ''}</Text>
      </View>
      {hasLaps ? <Segmented options={[['km', 'Por km'], ['laps', `Voltas (${data.laps.length})`]]} value={view} onChange={setView} /> : null}

      <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 2 }}>
        <Text style={[head, { width: labelW }]}>{isLaps ? 'Volta' : 'Km'}</Text>
        <Text style={[head, { width: 40 }]}>Ritmo</Text>
        <View style={{ flex: 1 }} />
        {showHr ? <Text style={[head, { width: 32, textAlign: 'right' }]}>FC</Text> : null}
        {showElev ? <Text style={[head, { width: 40, textAlign: 'right' }]}>Desn.</Text> : null}
      </View>

      {list.map((s, i) => {
        const best = i === sm.fastest;
        const label = isLaps ? `${i + 1} · ${fmtKm(s.km)}` : s.km < 0.95 ? fmtKm(s.km) : String(i + 1);
        return (
          <View key={i} accessible accessibilityLabel={`${isLaps ? 'Volta' : 'Quilômetro'} ${i + 1}: ${fmtPace(splitPace(s))} por km${s.hr ? `, ${s.hr} bpm` : ''}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 }}>
            <Text numberOfLines={1} style={{ width: labelW, fontFamily: f.body, fontSize: 12, color: c.muted }}>{label}</Text>
            <Text style={{ width: 40, fontFamily: best ? f.semi : f.medium, fontSize: 13, color: best ? c.accent : c.ink }}>{fmtPace(splitPace(s))}</Text>
            <View style={{ flex: 1, height: 12, justifyContent: 'center' }}>
              <View style={{ width: `${width(s)}%`, height: 12, borderRadius: 4, backgroundColor: tone(s) }} />
            </View>
            {showHr ? <Text style={{ width: 32, textAlign: 'right', fontFamily: f.body, fontSize: 12, color: c.muted }}>{s.hr ?? '—'}</Text> : null}
            {showElev ? <Text style={{ width: 40, textAlign: 'right', fontFamily: f.body, fontSize: 12, color: s.elev > 0 ? c.ink : c.muted }}>{s.elev > 0 ? `+${s.elev}` : s.elev}</Text> : null}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 2 }}>
        <Swatch color={c.accent} label="Mais rápido que a média" />
        <Swatch color={c.easy} label="Na média" />
        <Swatch color="#4A525E" label="Mais lento" />
      </View>
      <Text style={{ fontFamily: f.body, fontSize: 11, color: c.faint }}>
        Mais rápido: {isLaps ? `volta ${sm.fastest + 1}` : `km ${sm.fastest + 1}`} ({fmtPace(sm.minPace)}/km) · mais lento: {isLaps ? `volta ${sm.slowest + 1}` : `km ${sm.slowest + 1}`} ({fmtPace(sm.maxPace)}/km)
      </Text>
    </View>
    </View>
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
