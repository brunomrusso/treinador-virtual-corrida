import { View } from 'react-native';
import { fitnessLabel, fmtPace, stravaFitnessSuggestion } from '@tvc/engine';
import { usePlan } from '../state/PlanContext';
import { c } from '../theme';
import { Btn, Notice, T } from './ui';

/**
 * De onde vem o nível usado nos ritmos (teste, prova, Strava ou estimativa pelo nível)
 * e, quando o nível não foi medido, a sugestão calculada pelas corridas do Strava.
 */
export function FitnessSource() {
  const { plan, runs, today, applyStravaFitness } = usePlan();
  if (!plan) return null;
  const label = fitnessLabel(plan.profile);
  const sug = stravaFitnessSuggestion(plan, runs, today);
  return (
    <View style={{ gap: 8 }}>
      <T size={12} color={label.calibrated ? c.muted : c.mid}>{label.text}</T>
      {sug ? (
        <Notice>
          <T size={13} color="#C9D0D9">
            Pelas suas {sug.runs} últimas corridas no Strava (ritmo × FC), seu limiar parece ser <T size={13} weight="semi">{fmtPace(sug.thresholdNew)}/km</T>, e não {fmtPace(sug.thresholdNow)}/km. Usar essa estimativa até o próximo teste?
          </T>
          <Btn label="Usar a estimativa do Strava" kind="secondary" onPress={() => applyStravaFitness(sug.vdot)} style={{ alignSelf: 'flex-start', minHeight: 42 }} />
        </Notice>
      ) : null}
    </View>
  );
}
