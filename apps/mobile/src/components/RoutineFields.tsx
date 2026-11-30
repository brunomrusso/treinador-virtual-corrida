import { View } from 'react-native';
import { DAY_SHORT, type AthleteProfile } from '@tvc/engine';
import { Choice, Label, Row, T, Toggle } from './ui';

type Routine = Pick<AthleteProfile, 'daysPerWeek' | 'availDays' | 'longDay' | 'release' | 'trailDays' | 'treadmill'>;
const days = (list: number[]) => list.map(i => [i, DAY_SHORT[i]] as [number, string]);
const toggle = (list: number[], d: number) => (list.includes(d) ? list.filter(x => x !== d) : [...list, d].sort((a, b) => a - b));

/** Dias por semana, dias disponíveis, longão, liberação e (no trail) dias de trilha e esteira. */
export function RoutineFields({ value, onChange, trail }: { value: Routine; onChange: (v: Routine) => void; trail?: boolean }) {
  const trailDays = value.trailDays ?? value.availDays;
  const set = (patch: Partial<Routine>) => {
    const next = { ...value, ...patch };
    if (!next.availDays.includes(next.longDay)) next.longDay = next.availDays[next.availDays.length - 1] ?? 6;
    onChange(next);
  };
  return (
    <View style={{ gap: 20 }}>
      <View>
        <Label>Quantos dias por semana quer treinar?</Label>
        <Choice options={[2, 3, 4, 5, 6].map(n => [n, String(n)] as [number, string])} value={value.daysPerWeek} onChange={n => set({ daysPerWeek: n })} />
      </View>
      <View>
        <Label>Em quais dias você pode treinar?</Label>
        <Choice options={days([0, 1, 2, 3, 4, 5, 6])} value={value.availDays} onChange={d => set({ availDays: toggle(value.availDays, d) })} />
        <T muted size={12} style={{ marginTop: 6 }}>Marque pelo menos {value.daysPerWeek}. Se marcar mais, escolhemos os mais espaçados.</T>
      </View>
      <View>
        <Label>Dia do longão</Label>
        <Choice options={days(value.availDays)} value={value.longDay} onChange={d => set({ longDay: d })} />
      </View>
      {trail ? <>
        <View>
          <Label>Em quais desses dias você consegue ir à trilha?</Label>
          <Choice options={days(value.availDays)} value={trailDays} onChange={d => set({ trailDays: toggle(trailDays, d) })} />
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T weight="semi">Tenho esteira disponível</T>
            <T muted size={12}>Nos dias sem trilha, o treino vem para {value.treadmill ? 'a esteira' : 'a rua'}. No dia, dá para trocar.</T>
          </View>
          <Toggle label="Tenho esteira" value={!!value.treadmill} onChange={v => set({ treadmill: v })} />
        </Row>
      </> : null}
      <View>
        <Label>Liberação da planilha</Label>
        <Choice options={[['weekly', 'Semanal'], ['monthly', 'Mensal (4 semanas)']]} value={value.release} onChange={r => set({ release: r })} />
      </View>
    </View>
  );
}

export function routineError(v: Routine): string {
  return v.availDays.length < v.daysPerWeek ? `Marque pelo menos ${v.daysPerWeek} dias disponíveis.` : '';
}

/** "11/04/2027" ⇄ "2027-04-11" */
export const brToISO = (s: string): string | null => {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  if (dt.getMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
export const isoToBR = (s: string) => s.split('-').reverse().join('/');
