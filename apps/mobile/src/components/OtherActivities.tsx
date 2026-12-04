import { Linking, Pressable, View } from 'react-native';
import { DAY_SHORT, fmtDuration, sportLabel, weekday, type Activity } from '@tvc/engine';
import { stravaActivityUrl } from '../lib/strava';
import { c } from '../theme';
import { T } from './ui';

/**
 * Outros treinos da semana vindos do Strava (musculação, pedal, natação...).
 * Só para registro: não contam no volume de corrida nem na avaliação da semana.
 */
export function OtherActivities({ acts, compact }: { acts: Activity[]; compact?: boolean }) {
  if (!acts.length) return null;
  return (
    <View style={{ gap: 0 }}>
      {acts.map(a => {
        const detail = [a.movingMin ? fmtDuration(a.movingMin) : '', a.km >= 0.5 ? `${String(a.km).replace('.', ',')} km` : '', a.avgHr ? `${a.avgHr} bpm` : ''].filter(Boolean).join(' · ');
        return (
          <Pressable key={a.id} accessibilityRole="link" accessibilityLabel={`${sportLabel(a.sportType)}${a.name ? `, ${a.name}` : ''}. Abrir no Strava`}
            onPress={() => Linking.openURL(stravaActivityUrl(a.id))}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: compact ? 8 : 10, opacity: pressed ? 0.6 : 1 })}>
            <T muted size={12} style={{ width: 30 }}>{DAY_SHORT[weekday(a.date)]}</T>
            <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: '#7C8794' }} />
            <View style={{ flex: 1 }}>
              <T size={14} weight="medium" numberOfLines={1}>{sportLabel(a.sportType)}{a.name && a.name !== sportLabel(a.sportType) ? <T size={13} muted> · {a.name}</T> : null}</T>
              {detail ? <T muted size={12}>{detail}</T> : null}
            </View>
            <T size={11} color="#FC5200">Strava ›</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function OtherActivitiesNote() {
  return <T muted size={11} color={c.faint}>Do Strava, só para registro: não entram no volume de corrida nem nos ajustes do plano.</T>;
}
