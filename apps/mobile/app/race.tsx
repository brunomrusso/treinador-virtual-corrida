import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { addDays, parseTime, raceWarnings, type Race } from '@tvc/engine';
import { DateField } from '../src/components/DateField';
import { Btn, Card, Choice, Display, Field, FieldRow, IconBtn, Label, Notice, Row, Screen, T } from '../src/components/ui';
import { confirmAction } from '../src/lib/notify';
import { usePlan } from '../src/state/PlanContext';
import { c } from '../src/theme';

const ROAD = [5, 10, 21.1, 42.2];

/** Adicionar/editar uma prova B/C, ou editar a prova alvo (id = "target"). */
export default function RaceForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, today, changeProfile, saveRace, removeRace, dropTarget, reset } = usePlan();
  const [cancelling, setCancelling] = useState(false);
  const p = plan?.profile;
  const isTarget = id === 'target';
  const existing = plan?.races?.find(r => r.id === id);
  const init = isTarget && p
    ? { name: p.raceName ?? '', city: p.raceCity ?? '', country: p.raceCountry ?? '', mode: p.mode, km: String(p.mode === 'trail' ? p.trailKm ?? '' : p.goalDist ?? ''), dplus: String(p.trailDplus ?? ''),
        // sem prova-alvo ainda (manter/evoluir/começar): a data começa em branco
        date: ((p.goal ?? 'race') === 'race' ? p.raceDate : null) as string | null, goal: p.goalTime ?? '', priority: 'B' as 'B' | 'C' }
    : existing
      ? { name: existing.name, city: existing.city ?? '', country: existing.country ?? '', mode: existing.mode, km: String(existing.km), dplus: String(existing.dplus ?? ''), date: existing.date as string | null, goal: existing.goalTime ?? '', priority: existing.priority }
      : { name: '', city: '', country: 'Brasil', mode: 'road' as const, km: '10', dplus: '', date: null as string | null, goal: '', priority: 'B' as 'B' | 'C' };
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const up = (patch: Partial<typeof f>) => setF(prev => ({ ...prev, ...patch }));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/races'));
  if (!plan || !p) return null;

  const km = Number(f.km.replace(',', '.'));
  const date = f.date;
  const roadChoice = f.mode === 'road' && ROAD.includes(km) ? km : -1;
  const error = !(km > 0) ? 'Informe a distância.'
    : !date ? 'Escolha a data da prova.'
    : isTarget && date < addDays(today, 14) ? 'A prova alvo precisa estar a pelo menos 2 semanas.'
    : !isTarget && date < today ? 'A data já passou. Para guardar uma prova que você já correu, use "Já fiz uma" na aba Provas.'
    : !isTarget && (p.goal ?? 'race') === 'race' && date >= p.raceDate ? 'Provas B e C precisam ser antes da prova alvo. Para mudar a prova alvo, edite-a na aba Provas.'
    : isTarget && f.mode === 'road' && !ROAD.includes(km) ? 'Na rua, a prova alvo precisa ser 5, 10, 21 ou 42 km.'
    : f.goal && !parseTime(f.goal) ? 'Tempo-alvo no formato h:mm:ss ou mm:ss.' : '';
  const race: Race | null = !error && date ? {
    id: existing?.id ?? `p${Date.now().toString(36)}`, name: f.name.trim(), date, mode: f.mode, km,
    ...(f.city.trim() ? { city: f.city.trim() } : {}), ...(f.country.trim() ? { country: f.country.trim() } : {}),
    ...(f.mode === 'trail' && Number(f.dplus) > 0 ? { dplus: Number(f.dplus) } : {}), priority: f.priority, ...(f.goal ? { goalTime: f.goal } : {}),
  } : null;
  const warns = race && !isTarget ? raceWarnings(p, race) : [];
  const orphan = isTarget && date ? (plan.races ?? []).filter(r => r.date >= date && r.date >= today) : [];

  async function save() {
    if (!race || !date) return;
    setBusy(true);
    try {
      if (isTarget) {
        await changeProfile({
          ...p!, goal: 'race', maintainKm: undefined, raceName: race.name || undefined, raceCity: race.city, raceCountry: race.country, mode: race.mode, raceDate: date, goalTime: race.goalTime,
          ...(race.mode === 'road' ? { goalDist: km, trailKm: undefined, trailDplus: undefined } : { trailKm: km, trailDplus: race.dplus ?? 0 }),
        }, 'Prova alvo atualizada: o plano foi recalculado até a nova prova.');
      } else await saveRace(race);
      back();
    } finally { setBusy(false); }
  }

  return (
    <Screen footer={<View style={{ gap: 8 }}>
      {error ? <T size={13} color={c.danger}>{error}</T> : null}
      <Btn label={busy ? 'Salvando…' : isTarget ? 'Salvar e recalcular o plano' : existing ? 'Salvar alterações' : 'Adicionar ao calendário'} onPress={save} disabled={!!error || busy} />
    </View>}>
      <Row><IconBtn icon="back" label="Voltar" onPress={back} /></Row>
      <View style={{ gap: 6 }}>
        <Display size={28}>{isTarget ? 'Prova alvo' : existing ? 'Editar prova' : 'Nova prova'}</Display>
        <T muted>{isTarget ? 'É a prova que define o ciclo. Mudar distância ou data recalcula os treinos daqui para frente.' : 'Uma prova antes da alvo. O plano ajusta os treinos ao redor dela.'}</T>
      </View>

      <Field label="Nome da prova" value={f.name} onChangeText={v => up({ name: v })} placeholder="ex.: Meia de São Paulo" />
      <FieldRow>
        <Field label="Cidade (opcional)" value={f.city} onChangeText={v => up({ city: v })} placeholder="ex.: Campos do Jordão" />
        <Field label="País" value={f.country} onChangeText={v => up({ country: v })} placeholder="Brasil" />
      </FieldRow>
      <View><Label>Modalidade</Label><Choice options={[['road', 'Rua'], ['trail', 'Trail']]} value={f.mode} onChange={v => up({ mode: v, km: v === 'road' && !ROAD.includes(km) ? '10' : f.km })} columns={2} /></View>
      {f.mode === 'road' ? (
        <View>
          <Label>Distância</Label>
          <Choice options={[[5, '5k'], [10, '10k'], [21.1, '21k'], [42.2, '42k'], ...(isTarget ? [] : [[-1, 'Outra'] as [number, string]])]} value={roadChoice} onChange={v => up({ km: v > 0 ? String(v) : '' })} columns={isTarget ? 4 : 5} />
          {!isTarget && roadChoice === -1 ? <View style={{ marginTop: 10 }}><Field label="Distância" unit="km" value={f.km} onChangeText={v => up({ km: v })} keyboardType="decimal-pad" placeholder="15" /></View> : null}
        </View>
      ) : (
        <FieldRow>
          <Field label="Distância" unit="km" value={f.km} onChangeText={v => up({ km: v })} keyboardType="decimal-pad" placeholder="21" />
          <Field label="Altimetria D+" unit="m" value={f.dplus} onChangeText={v => up({ dplus: v })} keyboardType="number-pad" placeholder="900" />
        </FieldRow>
      )}
      <DateField label="Data" value={f.date} onChange={d => up({ date: d })} min={isTarget ? addDays(today, 14) : today} max={isTarget || (p.goal ?? 'race') !== 'race' ? undefined : addDays(p.raceDate, -1)} />
      <Field label="Tempo-alvo (opcional)" value={f.goal} onChangeText={v => up({ goal: v })} placeholder="ex.: 1:45:00" />

      {!isTarget ? (
        <View>
          <Label>Importância</Label>
          <Choice options={[['B', 'B · importante'], ['C', 'C · de treino']]} value={f.priority} onChange={v => up({ priority: v })} columns={2} />
          <T muted size={12} style={{ marginTop: 6 }}>{f.priority === 'B'
            ? 'Você quer ir bem: treinos mais leves nos 2 dias antes, longão da semana encurtado e dias de recuperação depois.'
            : 'Vale como treino forte: entra no lugar do treino do dia, sem polimento. Ótima para testar ritmo, tênis e nutrição.'}</T>
        </View>
      ) : null}

      {warns.map(w => <Notice key={w} tone="warn">{w}</Notice>)}
      {orphan.length ? <Notice tone="warn">{`Com essa data, ${orphan.length === 1 ? 'a prova' : 'as provas'} ${orphan.map(r => r.name || 'sem nome').join(', ')} ${orphan.length === 1 ? 'fica' : 'ficam'} depois da prova alvo e ${orphan.length === 1 ? 'sai' : 'saem'} do plano.`}</Notice> : null}

      {existing ? <Btn label="Remover prova" kind="ghost" textColor={c.danger}
        onPress={() => confirmAction('Remover a prova?', 'Os treinos daquela semana voltam ao normal.', 'Remover', async () => { await removeRace(existing.id); back(); })} /> : null}

      {/* Cancelar a prova-alvo fica aqui, fora da tela principal, para não ser tocado sem querer */}
      {isTarget && (p.goal ?? 'race') === 'race' ? (cancelling ? (
        <Card>
          <T weight="semi">Cancelar a prova-alvo?</T>
          <T muted size={13}>Para trocar por outra prova, é só mudar os dados acima. Se não vai mais correr nenhuma:</T>
          <Btn label="Continuar treinando sem prova" onPress={async () => { setCancelling(false); await dropTarget(); back(); }} />
          <T muted size={12}>Seus treinos feitos continuam no histórico. O plano segue em manutenção, sem data para acabar.</T>
          <Btn label="Encerrar o ciclo e montar outro plano" kind="secondary" onPress={reset} />
          <Btn label="Voltar" kind="ghost" onPress={() => setCancelling(false)} />
        </Card>
      ) : <Btn label="Cancelar prova-alvo" kind="ghost" textColor={c.danger} onPress={() => setCancelling(true)} />) : null}
    </Screen>
  );
}
