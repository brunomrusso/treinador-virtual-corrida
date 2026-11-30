import { Switch } from 'react-native';
import { DAY_SHORT, type AthleteProfile } from '@tvc/engine';
import { Chips, Label, P, Row } from './ui';

type Routine = Pick<AthleteProfile, 'daysPerWeek' | 'availDays' | 'longDay' | 'release' | 'trailDays' | 'treadmill'>;

/** Dias por semana, dias disponíveis, dia do longão e liberação — usado no cadastro e no perfil. */
export function RoutineFields({ value, onChange, trail }: { value: Routine; onChange: (v: Routine) => void; trail?: boolean }) {
  const trailDays = value.trailDays ?? value.availDays;
  const set = (patch: Partial<Routine>) => {
    const next = { ...value, ...patch };
    if (!next.availDays.includes(next.longDay)) next.longDay = next.availDays[next.availDays.length - 1] ?? 6;
    onChange(next);
  };
  return (
    <>
      <Label>Quantos dias por semana quer treinar?</Label>
      <Chips options={[2, 3, 4, 5, 6].map(n => [n, String(n)] as [number, string])} value={value.daysPerWeek} onChange={n => set({ daysPerWeek: n })} />
      <Label>Em quais dias você pode treinar?</Label>
      <Chips options={DAY_SHORT.map((d, i) => [i, d] as [number, string])} value={value.availDays}
        onChange={d => set({ availDays: value.availDays.includes(d) ? value.availDays.filter(x => x !== d) : [...value.availDays, d].sort((a, b) => a - b) })} />
      <P muted small style={{ marginTop: 6 }}>Marque pelo menos {value.daysPerWeek}. Se marcar mais, escolhemos os mais espaçados.</P>
      <Label>Dia preferido para o longão</Label>
      <Chips options={value.availDays.map(i => [i, DAY_SHORT[i]] as [number, string])} value={value.longDay} onChange={d => set({ longDay: d })} />
      {trail ? <>
        <Label>Em quais desses dias você consegue ir à trilha?</Label>
        <Chips options={value.availDays.map(i => [i, DAY_SHORT[i]] as [number, string])} value={trailDays}
          onChange={d => set({ trailDays: trailDays.includes(d) ? trailDays.filter(x => x !== d) : [...trailDays, d].sort((a, b) => a - b) })} />
        <Row style={{ marginTop: 16, justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <P style={{ flex: 1 }}>Tenho esteira disponível (academia ou em casa)</P>
          <Switch value={!!value.treadmill} onValueChange={v => set({ treadmill: v })} />
        </Row>
        <P muted small style={{ marginTop: 6 }}>Nos dias sem trilha, o treino já vem adaptado para {value.treadmill ? 'a esteira' : 'a rua'}. No próprio dia você pode trocar entre trilha, esteira e rua.</P>
      </> : null}
      <Label>Liberação da planilha</Label>
      <Chips options={[['weekly', 'Semanal'], ['monthly', 'Mensal (4 semanas)']]} value={value.release} onChange={r => set({ release: r })} />
    </>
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
