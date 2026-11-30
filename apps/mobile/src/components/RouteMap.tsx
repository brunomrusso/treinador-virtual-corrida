import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { decodePolyline, projectRoutes } from '@tvc/engine';
import { loadRoutes } from '../lib/strava';
import { c, f } from '../theme';

/**
 * Trajeto real do treino, desenhado a partir do Strava (sem mapa de fundo: só o percurso, com início e fim).
 * Esteira e atividades sem GPS não têm trajeto, então nada aparece.
 */
export function RouteMap({ activityIds, height = 190 }: { activityIds: number[]; height?: number }) {
  const [routes, setRoutes] = useState<[number, number][][] | null>(null);
  const [w, setW] = useState(0);
  const key = activityIds.join(',');
  useEffect(() => {
    let alive = true;
    loadRoutes(activityIds).then(p => { if (alive) setRoutes(p.map(decodePolyline).filter(r => r.length > 1)); }).catch(() => alive && setRoutes([]));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!routes || !routes.length) return null;

  const lines = w ? projectRoutes(routes, w, height, 18) : [];
  const d = lines.map(l => `M${l.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}`).join(' ');
  const start = lines[0]?.[0], end = lines[lines.length - 1]?.[lines[lines.length - 1].length - 1];
  const grid = [1, 2, 3, 4, 5].map(i => (i * w) / 6);

  return (
    <View style={{ gap: 6 }}>
      <View onLayout={e => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel="Mapa do percurso feito"
        style={{ height, borderRadius: 14, overflow: 'hidden', backgroundColor: c.surface2, borderWidth: 1, borderColor: c.lineSoft }}>
        {w ? (
          <Svg width={w} height={height}>
            {grid.map((x, i) => <Line key={`v${i}`} x1={x} y1={0} x2={x} y2={height} stroke={c.lineSoft} strokeWidth={1} />)}
            {[1, 2, 3].map(i => <Line key={`h${i}`} x1={0} y1={(i * height) / 4} x2={w} y2={(i * height) / 4} stroke={c.lineSoft} strokeWidth={1} />)}
            <Path d={d} stroke="#1C2A12" strokeWidth={8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <Path d={d} stroke={c.accent} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {start ? <Circle cx={start[0]} cy={start[1]} r={6} fill={c.easy} stroke={c.bg} strokeWidth={2} /> : null}
            {end ? <Circle cx={end[0]} cy={end[1]} r={6} fill={c.bg} stroke={c.accent} strokeWidth={3} /> : null}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <Legend color={c.easy} label="Início" />
        <Legend color={c.accent} label="Fim" ring />
        <Text style={{ marginLeft: 'auto', fontFamily: f.body, fontSize: 11, color: c.muted }}>Percurso via Strava</Text>
      </View>
    </View>
  );
}

function Legend({ color, label, ring }: { color: string; label: string; ring?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 9, height: 9, borderRadius: 9, backgroundColor: ring ? c.bg : color, borderWidth: ring ? 2 : 0, borderColor: color }} />
      <Text style={{ fontFamily: f.body, fontSize: 11, color: c.muted }}>{label}</Text>
    </View>
  );
}
