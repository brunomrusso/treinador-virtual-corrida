import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { hrZones, type ZoneSettings } from '@tvc/engine';
import { canUseLiveMap } from '../lib/mapbox';
import { stravaActivityUrl, useActivityDetail } from '../lib/strava';
import { f } from '../theme';
import { LiveMap, type Selection } from './LiveMap';
import { RouteMap } from './RouteMap';
import { SplitsChart } from './SplitsChart';
import { PoweredByStrava } from './StravaBrand';
import { Card, Display } from './ui';

// Mapa interativo já aberto nesta sessão do app (não volta para a imagem ao reabrir a tela)
const liveOpened = new Set<string>();

/**
 * Percurso (mapa), altimetria, FC e parciais de uma atividade do Strava, com o cursor compartilhado
 * entre gráficos e mapa. Usado no treino feito e nas provas do histórico.
 */
export function ActivityPanels({ ids, trail, zones, preferLaps, target }: {
  ids: number[]; trail: boolean; zones?: ZoneSettings; preferLaps?: boolean; target?: { fast: number; slow: number } | null;
}) {
  const [cursorIdx, setCursorIdx] = useState<number | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const detail = useActivityDetail(ids);
  const mapKey = ids.join(',');
  const [liveOpen, setLiveOpen] = useState(() => liveOpened.has(mapKey));
  const hasLive = canUseLiveMap() && (detail.data?.profile.filter(p => p[4] != null).length ?? 0) > 1;
  const style = trail ? 'outdoors' : 'dark';
  return (
    <>
      <Card>
        <Display size={15}>Percurso</Display>
        {hasLive && liveOpen
          ? <LiveMap profile={detail.data!.profile} mapStyle={style} hrZones={hrZones(zones)} cursor={cursorIdx} selection={selection} />
          : <RouteMap activityIds={ids} style={style} onOpenLive={hasLive ? () => { liveOpened.add(mapKey); setLiveOpen(true); } : undefined} />}
      </Card>
      <SplitsChart activityIds={ids} preferLaps={preferLaps} target={target} hrZones={hrZones(zones)}
        sharedCursor={{ index: cursorIdx, onChange: setCursorIdx }}
        selection={selection} onSelect={hasLive && liveOpen ? setSelection : undefined} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4 }}>
        <Text accessibilityRole="link" onPress={() => Linking.openURL(stravaActivityUrl(ids[0]))} style={{ color: '#FC5200', fontFamily: f.semi, fontSize: 14, textDecorationLine: 'underline' }}>View on Strava</Text>
        <PoweredByStrava />
      </View>
    </>
  );
}
