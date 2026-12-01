import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { profileStats, type ProfilePoint } from '@tvc/engine';
import { c, f } from '../theme';

const fmt = (n: number) => n.toLocaleString('pt-BR');
const fmtKm = (km: number) => (km % 1 === 0 ? String(km) : km.toFixed(1).replace('.', ','));

/** Perfil de altimetria da corrida (dados do Strava): área preenchida, altitude mín/máx e subida/descida. */
/** Vale a pena mostrar? (há altimetria e não é plano demais) */
export function hasElevation(profile: ProfilePoint[]) { const st = profileStats(profile); return !!st && st.max - st.min >= 4; }

export function ElevationChart({ profile, height = 110 }: { profile: ProfilePoint[]; height?: number }) {
  const [w, setW] = useState(0);
  const st = profileStats(profile);
  if (!st || st.max - st.min < 4) return null; // plano demais (ou esteira): o gráfico não diz nada
  const pad = 6, top = 8;
  const range = st.max - st.min;
  const x = (km: number) => (km / Math.max(st.km, 0.01)) * w;
  const y = (a: number) => top + (1 - (a - st.min) / range) * (height - top - pad);
  const line = profile.map(([km, a], i) => `${i ? 'L' : 'M'}${x(km).toFixed(1)},${y(a).toFixed(1)}`).join(' ');
  const area = `${line} L${w},${height} L0,${height} Z`;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: f.semi, fontSize: 15, color: c.ink }}>Altimetria</Text>
        <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>+{fmt(st.gain)} m · −{fmt(st.loss)} m</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ justifyContent: 'space-between', paddingTop: top - 6, paddingBottom: pad - 6, height }}>
          <Text style={axis}>{fmt(st.max)} m</Text>
          <Text style={axis}>{fmt(st.min)} m</Text>
        </View>
        <View style={{ flex: 1 }} onLayout={e => setW(Math.round(e.nativeEvent.layout.width))}
          accessible accessibilityLabel={`Altimetria: de ${st.min} a ${st.max} metros, subida de ${st.gain} metros`}>
          {w ? (
            <Svg width={w} height={height}>
              <Defs>
                <LinearGradient id="elev" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={c.accent} stopOpacity={0.35} />
                  <Stop offset="1" stopColor={c.accent} stopOpacity={0.02} />
                </LinearGradient>
              </Defs>
              <Line x1={0} x2={w} y1={y(st.max)} y2={y(st.max)} stroke={c.lineSoft} strokeDasharray="3 4" />
              <Line x1={0} x2={w} y1={y(st.min)} y2={y(st.min)} stroke={c.lineSoft} strokeDasharray="3 4" />
              <Path d={area} fill="url(#elev)" />
              <Path d={line} stroke={c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" />
            </Svg>
          ) : <View style={{ height }} />}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 48 }}>
        <Text style={axis}>0</Text>
        <Text style={axis}>{fmtKm(Math.round(st.km * 10) / 10)} km</Text>
      </View>
    </View>
  );
}

const axis = { fontFamily: f.body, fontSize: 10, color: c.faint, width: 40 } as const;
