import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { hrStats, pointAt, profileStats, type HrBounds, type ProfilePoint } from '@tvc/engine';
import { c, f } from '../theme';

/**
 * Gráficos do perfil da corrida (dados do Strava): altimetria e frequência cardíaca.
 * Os dois compartilham o mesmo cursor: arrastar o dedo (ou o mouse, clicando) em qualquer um
 * mostra o km, a altitude e a FC daquele ponto nos dois.
 */

const fmt = (n: number) => n.toLocaleString('pt-BR');
const fmtKm = (km: number) => (Math.round(km * 10) / 10).toFixed(1).replace('.', ',').replace(',0', '');
const fmtClock = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60); return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
const ZONE_COLORS = ['#7C8794', c.easy, c.mid, '#FB923C', c.hard];
const ZONE_NAMES = ['Recuperação', 'Leve', 'Moderado', 'Limiar', 'Forte'];

export const hasElevation = (p: ProfilePoint[]) => { const st = profileStats(p); return !!st && st.max - st.min >= 4; };
export const hasHr = (p: ProfilePoint[]) => !!hrStats(p);

type Cursor = { index: number | null; onChange: (i: number | null) => void };

/** Área transparente por cima do gráfico que transforma o toque/arrasto em índice do ponto. */
function Scrub({ points, width, cursor }: { points: ProfilePoint[]; width: number; cursor: Cursor }) {
  const kmMax = points[points.length - 1]?.[0] ?? 0;
  const at = (x: number | null) => cursor.onChange(x == null || !width ? null : pointAt(points, (Math.max(0, Math.min(width, x)) / width) * kmMax));
  return (
    <View
      style={[StyleSheet.absoluteFill, Platform.OS === 'web' ? ({ touchAction: 'pan-y', cursor: 'crosshair' } as any) : null]}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={e => at(e.nativeEvent.locationX)}
      onResponderMove={e => at(e.nativeEvent.locationX)}
      onResponderRelease={() => at(null)}
      onResponderTerminate={() => at(null)}
    />
  );
}

function Frame({ title, right, children }: { title: string; right: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 20 }}>
        <Text style={{ fontFamily: f.semi, fontSize: 15, color: c.ink }}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

const Readout = ({ children }: { children: ReactNode }) => (
  <Text style={{ fontFamily: f.semi, fontSize: 12, color: c.accent }}>{children}</Text>
);

/** Rótulos do eixo e área do gráfico com cursor. */
function Plot({ height, top, bottom, labels, points, cursor, draw, xLabel }: {
  height: number; top: string; bottom: string; labels?: boolean; points: ProfilePoint[]; cursor: Cursor;
  draw: (w: number) => ReactNode; xLabel: string;
}) {
  const [w, setW] = useState(0);
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {labels !== false ? (
          <View style={{ justifyContent: 'space-between', height, width: 44 }}>
            <Text style={axis}>{top}</Text>
            <Text style={axis}>{bottom}</Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }} onLayout={e => setW(Math.round(e.nativeEvent.layout.width))}>
          {w ? <Svg width={w} height={height}>{draw(w)}</Svg> : <View style={{ height }} />}
          {w ? <Scrub points={points} width={w} cursor={cursor} /> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 52 }}>
        <Text style={axis}>0</Text>
        <Text style={[axis, { textAlign: 'right' }]}>{xLabel}</Text>
      </View>
    </>
  );
}

/** Perfil de altimetria: área preenchida, altitude mín/máx, subida/descida e cursor. */
export function ElevationChart({ profile, cursor, height = 110 }: { profile: ProfilePoint[]; cursor: Cursor; height?: number }) {
  const st = profileStats(profile);
  if (!st || st.max - st.min < 4) return null;
  const pts = profile.filter(p => p[1] != null);
  const pad = 4, topPad = 6, range = st.max - st.min;
  const cur = cursor.index != null ? profile[cursor.index] : null;
  const curAlt = cur?.[1] ?? null;
  return (
    <Frame title="Altimetria" right={cur
      ? <Readout>km {fmtKm(cur[0])}{curAlt != null ? ` · ${fmt(curAlt)} m` : ''}</Readout>
      : <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>+{fmt(st.gain)} m · −{fmt(st.loss)} m</Text>}>
      <Plot height={height} top={`${fmt(st.max)} m`} bottom={`${fmt(st.min)} m`} points={profile} cursor={cursor} xLabel={`${fmtKm(st.km)} km`}
        draw={w => {
          const x = (km: number) => (km / Math.max(st.km, 0.01)) * w;
          const y = (a: number) => topPad + (1 - (a - st.min) / range) * (height - topPad - pad);
          const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1] as number).toFixed(1)}`).join(' ');
          return <>
            <Defs>
              <LinearGradient id="elev" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.accent} stopOpacity={0.35} />
                <Stop offset="1" stopColor={c.accent} stopOpacity={0.02} />
              </LinearGradient>
            </Defs>
            <Line x1={0} x2={w} y1={y(st.max)} y2={y(st.max)} stroke={c.lineSoft} strokeDasharray="3 4" />
            <Line x1={0} x2={w} y1={y(st.min)} y2={y(st.min)} stroke={c.lineSoft} strokeDasharray="3 4" />
            <Path d={`${line} L${x(pts[pts.length - 1][0])},${height} L${x(pts[0][0])},${height} Z`} fill="url(#elev)" />
            <Path d={line} stroke={c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" />
            {cur ? <>
              <Line x1={x(cur[0])} x2={x(cur[0])} y1={0} y2={height} stroke={c.ink} strokeOpacity={0.5} strokeWidth={1} />
              {curAlt != null ? <Circle cx={x(cur[0])} cy={y(curAlt)} r={4.5} fill={c.bg} stroke={c.accent} strokeWidth={2} /> : null}
            </> : null}
          </>;
        }} />
    </Frame>
  );
}

/** Frequência cardíaca ao longo do percurso, com as faixas das zonas do atleta e o tempo em cada zona. */
export function HrChart({ profile, zones, cursor, height = 110 }: { profile: ProfilePoint[]; zones?: HrBounds | null; cursor: Cursor; height?: number }) {
  const st = hrStats(profile, zones);
  if (!st) return null;
  const pts = profile.filter(p => p[2] != null && (p[2] as number) > 0);
  const lo = Math.max(40, st.min - 6), hi = st.max + 6;
  const kmMax = profile[profile.length - 1][0];
  const cur = cursor.index != null ? profile[cursor.index] : null;
  const curHr = cur?.[2] ?? null;
  const totalZone = st.timeInZone?.reduce((a, b) => a + b, 0) ?? 0;
  return (
    <Frame title="Frequência cardíaca" right={cur
      ? <Readout>km {fmtKm(cur[0])}{curHr ? ` · ${curHr} bpm` : ''}</Readout>
      : <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>média {st.avg} · máx {st.max} bpm</Text>}>
      <Plot height={height} top={`${hi}`} bottom={`${lo} bpm`} points={profile} cursor={cursor} xLabel={`${fmtKm(kmMax)} km`}
        draw={w => {
          const x = (km: number) => (km / Math.max(kmMax, 0.01)) * w;
          const y = (b: number) => (1 - (Math.min(hi, Math.max(lo, b)) - lo) / (hi - lo)) * height;
          const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[2] as number).toFixed(1)}`).join(' ');
          return <>
            {zones?.length === 5 ? zones.map((z, i) => {
              const y1 = y(Math.min(hi, z.max)), y2 = y(Math.max(lo, z.min));
              return y2 > y1 ? <Rect key={i} x={0} y={y1} width={w} height={y2 - y1} fill={ZONE_COLORS[i]} opacity={0.09} /> : null;
            }) : null}
            <Line x1={0} x2={w} y1={y(st.avg)} y2={y(st.avg)} stroke={c.muted} strokeOpacity={0.6} strokeDasharray="3 4" />
            <Path d={line} stroke={c.hard} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
            {cur ? <>
              <Line x1={x(cur[0])} x2={x(cur[0])} y1={0} y2={height} stroke={c.ink} strokeOpacity={0.5} strokeWidth={1} />
              {curHr ? <Circle cx={x(cur[0])} cy={y(curHr)} r={4.5} fill={c.bg} stroke={c.hard} strokeWidth={2} /> : null}
            </> : null}
          </>;
        }} />
      {st.timeInZone && totalZone > 0 ? (
        <View style={{ gap: 6, paddingTop: 4 }}>
          <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>Tempo em cada zona</Text>
          {st.timeInZone.map((sec, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              accessible accessibilityLabel={`Zona ${i + 1}, ${ZONE_NAMES[i]}: ${fmtClock(sec)}`}>
              <Text style={{ width: 96, fontFamily: f.body, fontSize: 12, color: c.muted }} numberOfLines={1}>Z{i + 1} · {ZONE_NAMES[i]}</Text>
              <View style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: c.lineSoft, overflow: 'hidden' }}>
                <View style={{ width: `${(sec / totalZone) * 100}%`, height: '100%', backgroundColor: ZONE_COLORS[i] }} />
              </View>
              <Text style={{ width: 44, textAlign: 'right', fontFamily: f.medium, fontSize: 12, color: sec ? c.ink : c.faint }}>{fmtClock(sec)}</Text>
            </View>
          ))}
        </View>
      ) : !zones ? (
        <Text style={{ fontFamily: f.body, fontSize: 11, color: c.faint }}>Cadastre suas zonas de FC (Perfil → Zonas) para ver o tempo em cada zona.</Text>
      ) : null}
    </Frame>
  );
}

const axis = { fontFamily: f.body, fontSize: 10, color: c.faint } as const;
