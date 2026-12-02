import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { fmtPace, hrStats, paceSeries, percentile, type HrBounds, type ProfilePoint } from '@tvc/engine';
import { loadMapboxGL } from '../lib/mapbox';
import { c, f } from '../theme';
import { Segmented } from './ui';

/**
 * Mapa interativo do treino (web, Mapbox GL): zoom com pinça/rolagem, arrastar, tela cheia,
 * trajeto colorido por ritmo ou por FC, marcadores de km, ponto que acompanha o cursor dos gráficos
 * e o trecho da parcial/volta escolhida em destaque.
 */

const ZONE_COLORS = ['#7C8794', c.easy, c.mid, '#FB923C', c.hard];
const GRAY = '#7C8794';

/** Mistura de cores para a escala rápido → lento (verde-limão → âmbar → rosa). */
function scale(t: number): string {
  const stops: [number, [number, number, number]][] = [[0, [180, 255, 0]], [0.5, [251, 191, 36]], [1, [251, 113, 133]]];
  const x = Math.max(0, Math.min(1, t));
  const i = x <= 0.5 ? 0 : 1;
  const [t0, a] = stops[i], [t1, b] = stops[i + 1];
  const k = (x - t0) / (t1 - t0);
  const ch = (j: number) => Math.round(a[j] + (b[j] - a[j]) * k).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

export type MapMode = 'pace' | 'hr';
export interface Selection { from: number; to: number; label: string }

export function LiveMap({ profile, mapStyle, hrZones, cursor, selection, height: baseHeight = 240 }: {
  profile: ProfilePoint[]; mapStyle: 'dark' | 'outdoors'; hrZones?: HrBounds | null;
  cursor: number | null; selection: Selection | null; height?: number;
}) {
  const box = useRef<any>(null);
  const map = useRef<any>(null);
  const cursorMarker = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<MapMode>('pace');
  const [big, setBig] = useState(false);

  const pts = useMemo(() => profile.filter(p => p[4] != null && p[5] != null), [profile]);
  const kmMax = pts.length ? pts[pts.length - 1][0] : 0;
  const hasHr = useMemo(() => !!hrStats(profile), [profile]);

  // cores de cada ponto + legenda
  const coloring = useMemo(() => {
    if (mode === 'hr' && hasHr) {
      const hrs = pts.map(p => (p[2] ?? null) as number | null);
      if (hrZones?.length === 5) {
        const zoneOf = (h: number) => { const z = hrZones.findIndex(b => h <= b.max); return z < 0 ? 4 : z; };
        return { colors: hrs.map(h => (h ? ZONE_COLORS[zoneOf(h)] : GRAY)), legend: { kind: 'zones' as const } };
      }
      const lo = percentile(hrs, 0.05) ?? 100, hi = percentile(hrs, 0.95) ?? 180;
      return { colors: hrs.map(h => (h ? scale((h - lo) / Math.max(1, hi - lo)) : GRAY)), legend: { kind: 'range' as const, left: `${lo} bpm`, right: `${hi} bpm` } };
    }
    const ps = paceSeries(pts);
    const lo = percentile(ps, 0.1), hi = percentile(ps, 0.9);
    if (lo == null || hi == null) return { colors: pts.map(() => c.accent), legend: null };
    return {
      colors: ps.map(p => (p == null ? GRAY : scale((p - lo) / Math.max(0.05, hi - lo)))),
      legend: { kind: 'range' as const, left: `${fmtPace(lo)}/km rápido`, right: `${fmtPace(hi)}/km lento` },
    };
  }, [pts, mode, hasHr, hrZones]);

  const gradient = useMemo(() => {
    const stops: any[] = [];
    let last = -1;
    pts.forEach((p, i) => {
      const prog = kmMax ? Math.min(1, p[0] / kmMax) : 0;
      if (prog <= last) return;
      stops.push(prog, coloring.colors[i]);
      last = prog;
    });
    if (stops.length < 4) return c.accent;
    return ['interpolate', ['linear'], ['line-progress'], ...stops];
  }, [pts, kmMax, coloring]);

  // cria o mapa
  useEffect(() => {
    if (pts.length < 2 || !box.current) return;
    let alive = true;
    loadMapboxGL().then(gl => {
      if (!alive || !box.current) return;
      const lngs = pts.map(p => p[5] as number), lats = pts.map(p => p[4] as number);
      const m = new gl.Map({
        container: box.current,
        style: mapStyle === 'outdoors' ? 'mapbox://styles/mapbox/outdoors-v12' : 'mapbox://styles/mapbox/dark-v11',
        bounds: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        fitBoundsOptions: { padding: 36 },
        cooperativeGestures: true, // no celular: dois dedos para mexer, um dedo continua rolando a página
        locale: { 'ScrollZoomBlocker.CtrlMessage': 'Use Ctrl + rolagem para dar zoom', 'ScrollZoomBlocker.CmdMessage': 'Use ⌘ + rolagem para dar zoom', 'TouchPanBlocker.Message': 'Use dois dedos para mover o mapa' },
      });
      map.current = m;
      m.addControl(new gl.NavigationControl({ showCompass: false }), 'top-right');
      m.addControl(new gl.FullscreenControl(), 'top-right');
      m.on('load', () => {
        if (!alive) return;
        const coords = pts.map(p => [p[5], p[4]]);
        m.addSource('route', { type: 'geojson', lineMetrics: true, data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } } });
        m.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#090B0D', 'line-width': 8, 'line-opacity': 0.55 } });
        m.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': 4.5, 'line-gradient': gradient } });
        m.addSource('sel', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({ id: 'sel', type: 'line', source: 'sel', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 7, 'line-opacity': 0.95 } });

        // início, fim e marcadores de km (a cada 1 km; a cada 5 km em corridas longas)
        const pin = (bg: string, txt: string, size = 18, fg = '#090B0D') => {
          const el = document.createElement('div');
          el.style.cssText = `width:${size}px;height:${size}px;border-radius:99px;background:${bg};color:${fg};border:2px solid #090B0D;display:flex;align-items:center;justify-content:center;font:600 10px Inter, system-ui, sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.5)`;
          el.textContent = txt;
          return el;
        };
        const every = kmMax > 25 ? 5 : 1;
        for (let k = every; k < kmMax - 0.05; k += every) {
          const p = pts.reduce((a, b) => (Math.abs(b[0] - k) < Math.abs(a[0] - k) ? b : a));
          new gl.Marker({ element: pin('#FFFFFF', String(k), 20) }).setLngLat([p[5], p[4]]).addTo(m);
        }
        new gl.Marker({ element: pin(c.easy, '', 14) }).setLngLat(coords[0]).addTo(m);
        new gl.Marker({ element: pin(c.accent, '', 14) }).setLngLat(coords[coords.length - 1]).addTo(m);
        const cur = pin('#090B0D', '', 16, '#FFF');
        cur.style.border = `3px solid ${c.accent}`;
        cur.style.display = 'none';
        cursorMarker.current = new gl.Marker({ element: cur }).setLngLat(coords[0]).addTo(m);
        setReady(true);
      });
      m.on('error', (e: any) => { if (!m.loaded()) setError(e?.error?.message || 'Erro ao carregar o mapa'); });
    }).catch(e => alive && setError(e?.message || 'Erro ao carregar o mapa'));
    return () => { alive = false; map.current?.remove(); map.current = null; setReady(false); };
    // o mapa é recriado só quando o percurso ou o estilo mudam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, mapStyle]);

  // cores (ritmo/FC)
  useEffect(() => { if (ready) map.current?.setPaintProperty('route', 'line-gradient', gradient); }, [ready, gradient]);

  // ponto que acompanha o cursor dos gráficos
  useEffect(() => {
    const mk = cursorMarker.current;
    if (!ready || !mk) return;
    const p = cursor != null ? profile[cursor] : null;
    if (p && p[4] != null && p[5] != null) { mk.setLngLat([p[5], p[4]]); mk.getElement().style.display = 'flex'; }
    else mk.getElement().style.display = 'none';
  }, [ready, cursor, profile]);

  // trecho escolhido (parcial ou volta)
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const seg = selection ? pts.filter(p => p[0] >= selection.from - 0.005 && p[0] <= selection.to + 0.005).map(p => [p[5], p[4]]) : [];
    m.getSource('sel')?.setData(seg.length > 1
      ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: seg } }
      : { type: 'FeatureCollection', features: [] });
    if (seg.length > 1) {
      const xs = seg.map(s => s[0] as number), ys = seg.map(s => s[1] as number);
      m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 60, maxZoom: 16, duration: 600 });
    }
  }, [ready, selection, pts]);

  // ampliar/reduzir: avisa o mapa do novo tamanho
  useEffect(() => { const t = setTimeout(() => map.current?.resize(), 50); return () => clearTimeout(t); }, [big]);

  if (pts.length < 2) return null;
  const height = big ? Math.max(baseHeight * 2, 440) : baseHeight;
  return (
    <View style={{ gap: 10 }}>
      {hasHr ? <Segmented<MapMode> options={[['pace', 'Cor por ritmo'], ['hr', 'Cor por FC']]} value={mode} onChange={setMode} /> : null}
      <View style={{ height, borderRadius: 14, overflow: 'hidden', backgroundColor: c.surface2 }}>
        <View ref={box} style={{ width: '100%', height: '100%' }} />
        {!ready && !error ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.accent} /></View> : null}
        {error ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 16 }}><Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12, textAlign: 'center' }}>{error}</Text></View> : null}
        <Pressable accessibilityRole="button" onPress={() => setBig(!big)}
          style={({ pressed }) => ({ position: 'absolute', left: 10, top: 10, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: pressed ? c.raised : 'rgba(9,11,13,0.85)', borderWidth: 1, borderColor: c.line })}>
          <Text style={{ fontFamily: f.semi, fontSize: 12, color: c.ink }}>{big ? 'Reduzir' : 'Ampliar'}</Text>
        </Pressable>
      </View>
      {coloring.legend?.kind === 'range' ? (
        <View style={{ gap: 4 }}>
          <View style={{ height: 6, borderRadius: 3, flexDirection: 'row', overflow: 'hidden' }}>
            {Array.from({ length: 20 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: scale(i / 19) }} />)}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={legendText}>{coloring.legend.left}</Text>
            <Text style={legendText}>{coloring.legend.right}</Text>
          </View>
        </View>
      ) : coloring.legend?.kind === 'zones' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {ZONE_COLORS.map((col, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: col }} />
              <Text style={legendText}>Z{i + 1}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {selection ? <Text style={{ fontFamily: f.semi, fontSize: 12, color: c.ink }}>Em destaque: {selection.label}</Text> : null}
    </View>
  );
}

const legendText = { fontFamily: f.body, fontSize: 11, color: c.muted } as const;
