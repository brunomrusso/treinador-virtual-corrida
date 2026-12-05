import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { editionsOf, fmtPace, fmtRaceTime, isPersonalRecord, parseRaceTime, raceCalendar, raceMedals, type Mode, type RaceResult } from '@tvc/engine';
import { Asset } from 'expo-asset';
import { canShareCard, renderRaceCard, shareOrDownload } from '../src/lib/shareCard';
import { ActivityPanels } from '../src/components/ActivityPanels';
import { DateField, fmtDateLong } from '../src/components/DateField';
import { Btn, Card, Choice, Display, Field, FieldRow, IconBtn, Kicker, Label, Notice, Row, Screen, StatGrid, T, TextLink } from '../src/components/ui';
import { confirmAction, notify } from '../src/lib/notify';
import { deleteResult, refreshResults, saveResult, useRaceResults } from '../src/lib/raceHistory';
import { stravaFindRuns, type StravaRun } from '../src/lib/strava';
import { supabase } from '../src/lib/supabase';
import { usePlan } from '../src/state/PlanContext';
import { c, n1 } from '../src/theme';

const place = (r: { city?: string | null; country?: string | null }) => [r.city, r.country].filter(Boolean).join(', ');

/**
 * Prova do histórico: ver (resultado, mapa, altimetria, parciais) e cadastrar/editar.
 * id = "new" para nova; `from` = chave de uma prova do calendário (alvo ou B/C já passada) para registrar o resultado.
 */
export default function RaceResultScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { plan, today } = usePlan();
  const { results, loaded } = useRaceResults();
  const existing = results.find(r => r.id === id) ?? null;
  const [editing, setEditing] = useState(id === 'new');
  if (id !== 'new' && !loaded) return <Screen><T muted>Carregando…</T></Screen>;
  if (id !== 'new' && !existing) return <Screen><Row><IconBtn icon="back" label="Voltar" onPress={back} /></Row><T muted>Prova não encontrada.</T></Screen>;

  if (editing || !existing) {
    // Prefill: prova do plano que já passou (alvo ou B/C)
    const src = from ? raceCalendar(plan, results, today).find(x => x.key === from) : null;
    return <ResultForm existing={existing} prefill={src ? { date: src.date, name: src.name, city: src.city, country: src.country, mode: src.mode, km: src.km, dplus: src.dplus, timeSec: src.planTimeSec } : null}
      onDone={saved => (existing ? setEditing(false) : saved ? router.replace({ pathname: '/race-result', params: { id: saved.id } }) : back())} />;
  }
  return <ResultView r={existing} all={results} onEdit={() => setEditing(true)} />;
}

function back() { if (router.canGoBack()) router.back(); else router.replace('/races'); }

function ResultView({ r, all, onEdit }: { r: RaceResult; all: RaceResult[]; onEdit: () => void }) {
  const { plan } = usePlan();
  const pr = isPersonalRecord(r, all);
  const medal = raceMedals(all).get(r.id);
  const editions = editionsOf(r, all);
  const [sharing, setSharing] = useState(false);
  async function share() {
    setSharing(true);
    try {
      let logoUrl: string | undefined;
      try { logoUrl = Asset.fromModule(require('../assets/brand/logo-horizontal.png')).uri; } catch { /* desenha o nome em texto */ }
      const blob = await renderRaceCard(r, { medal, pr, logoUrl });
      const out = await shareOrDownload(blob, `${r.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.png`, r.name);
      if (out === 'downloaded') notify('Imagem salva', 'O card da prova foi baixado. É só postar!');
    } catch (e: any) { notify('Não foi possível gerar o card', e?.message ?? ''); }
    finally { setSharing(false); }
  }
  const pace = r.timeSec && r.km ? fmtPace(r.timeSec / 60 / r.km) : null;
  return (
    <Screen footer={<Row style={{ gap: 8 }}>
      {canShareCard() ? <Btn label={sharing ? 'Gerando…' : 'Compartilhar'} onPress={share} disabled={sharing} style={{ flex: 1 }} /> : null}
      <Btn label="Editar" kind="secondary" onPress={onEdit} style={{ flex: 1 }} />
    </Row>}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconBtn icon="back" label="Voltar" onPress={back} />
        <TextLink onPress={onEdit}>Editar</TextLink>
      </Row>
      <View style={{ gap: 4 }}>
        <Kicker>{fmtDateLong(r.date).toUpperCase()}{place(r) ? ` · ${place(r).toUpperCase()}` : ''}</Kicker>
        <Display size={28}>{r.name}</Display>
        <T muted size={14}>{n1(r.km)} km{r.dplus ? ` · ${r.dplus.toLocaleString('pt-BR')} m D+` : ''} · {r.mode === 'trail' ? 'trail' : 'rua'}</T>
      </View>
      <Card highlight>
        <StatGrid items={[
          { label: 'Tempo', value: r.timeSec ? fmtRaceTime(r.timeSec) : '—' },
          ...(pace ? [{ label: 'Ritmo médio', value: pace, unit: '/km' }] : []),
          ...(r.position ? [{ label: 'Colocação', value: r.position }] : []),
        ]} />
        {pr ? <T size={13} color={c.accent} weight="semi">🏆 Recorde pessoal nos {pr}</T>
          : medal ? <T size={13} weight="semi" color={['', '#F5C542', '#C9D1DB', '#D08A4E'][medal]}>{medal}º melhor tempo na distância</T> : null}
        {r.shoe ? <T muted size={13}>👟 {r.shoe}</T> : null}
        {r.note ? <T size={13}>“{r.note}”</T> : null}
      </Card>
      {editions.length ? (
        <Card>
          <Display size={15}>Outras edições</Display>
          {editions.map(e => {
            const diff = r.timeSec && e.timeSec ? r.timeSec - e.timeSec : null;
            return (
              <Pressable key={e.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: e.id } })}>
                <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                  <View style={{ flex: 1 }}><T size={14}>{e.date.slice(0, 4)}</T><T muted size={12} numberOfLines={1}>{e.name}</T></View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T size={14} weight="semi">{e.timeSec ? fmtRaceTime(e.timeSec) : '—'}</T>
                    {diff ? <T size={11} color={diff < 0 ? c.accent : c.muted}>{diff < 0 ? `esta foi ${fmtRaceTime(-diff)} mais rápida` : `esta foi ${fmtRaceTime(diff)} mais lenta`}</T> : null}
                  </View>
                </Row>
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      {r.stravaId ? <ActivityPanels ids={[r.stravaId]} trail={r.mode === 'trail'} zones={plan?.profile.zones} /> : (
        <T muted size={12}>Ligue esta prova a uma corrida do Strava (em Editar) para ver o mapa, a altimetria e as parciais.</T>
      )}
    </Screen>
  );
}

type Prefill = Partial<Pick<RaceResult, 'date' | 'name' | 'city' | 'country' | 'mode' | 'km' | 'dplus' | 'timeSec'>> | null;

function ResultForm({ existing, prefill, onDone }: { existing: RaceResult | null; prefill: Prefill; onDone: (saved: RaceResult | null) => void }) {
  const { today, strava } = usePlan();
  const { results } = useRaceResults();
  const base = existing ?? prefill ?? {};
  const [f, setF] = useState({
    date: (base.date ?? null) as string | null, name: base.name ?? '', city: base.city ?? '', country: base.country ?? (existing ? '' : 'Brasil'),
    mode: (base.mode ?? 'road') as Mode, km: base.km ? String(base.km).replace('.', ',') : '', dplus: base.dplus ? String(base.dplus) : '',
    time: base.timeSec ? fmtRaceTime(base.timeSec) : '', position: existing?.position ?? '', note: existing?.note ?? '', shoe: existing?.shoe ?? '',
    stravaId: existing?.stravaId ?? null as number | null,
  });
  const up = (p: Partial<typeof f>) => setF(prev => ({ ...prev, ...p }));
  const [busy, setBusy] = useState(false);
  const [runs, setRuns] = useState<StravaRun[] | null>(null);
  const [searching, setSearching] = useState(false);
  // Nome da atividade no Strava, quando difere do nome digitado (o atleta escolhe se quer usar)
  const [stravaName, setStravaName] = useState<string | null>(null);
  // Tênis já usados em outras provas, para escolher com um toque
  const shoes = [...new Set(results.map(r => r.shoe?.trim()).filter((x): x is string => !!x))].slice(0, 6);

  const km = Number(f.km.replace(',', '.'));
  const timeSec = f.time ? parseRaceTime(f.time, km) : null;
  const error = !f.name.trim() ? 'Dê um nome para a prova.' : !f.date ? 'Escolha a data.' : f.date > today ? 'Para provas futuras, use "Adicionar prova".'
    : !(km > 0) ? 'Informe a distância.' : f.time && !timeSec ? 'Tempo no formato h:mm:ss (ex.: 1:45:12) ou mm:ss.' : '';

  async function applyStravaName() {
    if (!f.stravaId) return;
    const { data } = await supabase.from('strava_activities').select('name').eq('id', f.stravaId).maybeSingle();
    if (data?.name) up({ name: data.name }); else notify('Strava', 'Não achei o nome dessa atividade.');
  }

  async function search() {
    if (!f.date) return;
    setSearching(true);
    try { setRuns(await stravaFindRuns(f.date)); }
    catch (e: any) { notify('Strava', e?.message ?? 'Não foi possível buscar'); }
    finally { setSearching(false); }
  }
  function pick(r: StravaRun) {
    up({
      stravaId: r.id, km: String(r.km).replace('.', ','), dplus: r.elevGain ? String(r.elevGain) : f.dplus,
      // Em prova vale o tempo total (relógio corrido), não só o tempo em movimento
      time: fmtRaceTime(r.elapsedSec || r.movingSec), mode: r.sportType === 'TrailRun' ? 'trail' : f.mode, name: f.name.trim() ? f.name : r.name,
    });
    setStravaName(f.name.trim() && f.name.trim() !== r.name.trim() ? r.name : null);
    setRuns(null);
  }

  async function save() {
    if (error || !f.date) return;
    setBusy(true);
    try {
      const saved = await saveResult({
        id: existing?.id, date: f.date, name: f.name.trim(), city: f.city.trim() || null, country: f.country.trim() || null, mode: f.mode, km,
        dplus: Number(f.dplus) || 0, timeSec, position: f.position.trim() || null, note: f.note.trim() || null, shoe: f.shoe.trim() || null, stravaId: f.stravaId,
      });
      const all = await refreshResults();
      const pr = isPersonalRecord(saved, all);
      if (pr) notify('Novo recorde pessoal! 🏆', `Seu melhor tempo nos ${pr}: ${fmtRaceTime(saved.timeSec!)}.`);
      onDone(saved);
    } catch (e: any) { notify('Não foi possível salvar', e?.message ?? 'Tente de novo.'); }
    finally { setBusy(false); }
  }

  const dup = !existing && f.date ? results.find(r => r.date === f.date) : null;
  return (
    <Screen footer={<View style={{ gap: 8 }}>
      {error && (f.name || f.date) ? <T size={13} color={c.danger}>{error}</T> : null}
      <Btn label={busy ? 'Salvando…' : existing ? 'Salvar alterações' : 'Salvar no histórico'} onPress={save} disabled={!!error || busy} />
    </View>}>
      <Row><IconBtn icon="back" label="Voltar" onPress={() => onDone(null)} /></Row>
      <View style={{ gap: 6 }}>
        <Display size={28}>{existing ? 'Editar prova' : 'Prova que já fiz'}</Display>
        <T muted>Fica no seu histórico, mesmo se você trocar de plano. Com o Strava, o app busca a corrida pela data.</T>
      </View>

      <Field label="Nome da prova" value={f.name} onChangeText={v => { up({ name: v }); setStravaName(null); }} placeholder="ex.: Meia de São Paulo" />
      {stravaName ? (
        <Pressable accessibilityRole="button" onPress={() => { up({ name: stravaName }); setStravaName(null); }} style={{ marginTop: -6 }}>
          <T size={13} color={c.accent}>Usar o nome do Strava: “{stravaName}”</T>
        </Pressable>
      ) : null}
      <DateField label="Data" value={f.date} onChange={d => { up({ date: d, stravaId: f.date === d ? f.stravaId : null }); setRuns(null); }} max={today} />

      {strava?.connected && f.date ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T weight="semi">Strava</T>
            {f.stravaId ? <T size={12} color={c.accent}>corrida ligada</T> : null}
          </Row>
          {f.stravaId ? (<>
            <Row style={{ gap: 8 }}>
              <Btn label="Trocar" kind="secondary" onPress={search} style={{ flex: 1, minHeight: 42 }} />
              <Btn label="Desligar" kind="ghost" onPress={() => up({ stravaId: null })} style={{ flex: 1, minHeight: 42 }} />
            </Row>
            {!stravaName ? <TextLink onPress={applyStravaName}>Usar o nome da atividade do Strava</TextLink> : null}
          </>) : <Btn label={searching ? 'Buscando…' : 'Buscar a corrida deste dia'} kind="secondary" onPress={search} disabled={searching} style={{ minHeight: 44 }} />}
          {runs ? (runs.length ? runs.map(r => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => pick(r)}
              style={({ pressed }) => ({ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: r.id === f.stravaId ? c.accent : c.line, opacity: pressed ? 0.7 : 1, gap: 2 })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T weight="semi" numberOfLines={1} style={{ flex: 1 }}>{r.name}</T>
                {r.isRace ? <T size={11} color={c.accent} weight="semi">PROVA</T> : null}
              </Row>
              <T muted size={12}>{n1(r.km)} km · {fmtRaceTime(r.elapsedSec || r.movingSec)}{r.elevGain ? ` · ${r.elevGain} m D+` : ''}{r.avgHr ? ` · FC ${r.avgHr}` : ''}</T>
            </Pressable>
          )) : <T muted size={13}>Nenhuma corrida no Strava nesse dia.</T>) : null}
          <T muted size={11}>Ao escolher, distância, subida e tempo são preenchidos (dá para ajustar). O mapa e as parciais aparecem na prova.</T>
        </Card>
      ) : null}

      <View><Label>Modalidade</Label><Choice options={[['road', 'Rua'], ['trail', 'Trail']]} value={f.mode} onChange={v => up({ mode: v })} columns={2} /></View>
      <FieldRow>
        <Field label="Distância" unit="km" value={f.km} onChangeText={v => up({ km: v })} keyboardType="decimal-pad" placeholder="21,1" />
        <Field label="Subida D+" unit="m" value={f.dplus} onChangeText={v => up({ dplus: v })} keyboardType="number-pad" placeholder={f.mode === 'trail' ? '900' : '0'} />
      </FieldRow>
      <FieldRow>
        <Field label="Tempo" value={f.time} onChangeText={v => up({ time: v })} placeholder="1:45:12" />
        <Field label="Colocação (opcional)" value={f.position} onChangeText={v => up({ position: v })} placeholder="ex.: 12º categoria" />
      </FieldRow>
      <FieldRow>
        <Field label="Cidade" value={f.city} onChangeText={v => up({ city: v })} placeholder="ex.: Campos do Jordão" />
        <Field label="País" value={f.country} onChangeText={v => up({ country: v })} placeholder="Brasil" />
      </FieldRow>
      <View style={{ gap: 8 }}>
        <Field label="Tênis (opcional)" value={f.shoe} onChangeText={v => up({ shoe: v })} placeholder="ex.: Nike Vaporfly 3" />
        {shoes.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {shoes.map(sh => (
              <Pressable key={sh} accessibilityRole="button" onPress={() => up({ shoe: sh })}
                style={{ paddingHorizontal: 10, height: 30, borderRadius: 15, justifyContent: 'center', borderWidth: 1, borderColor: f.shoe === sh ? c.accent : c.line }}>
                <T size={12} color={f.shoe === sh ? c.accent : c.ink}>{sh}</T>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <Field label="Como foi (opcional)" value={f.note} onChangeText={v => up({ note: v })} placeholder="Clima, estratégia, o que aprendeu…" multiline />
      {dup ? <Notice tone="warn">{`Você já tem "${dup.name}" nessa data no histórico.`}</Notice> : null}

      {existing ? <Btn label="Remover do histórico" kind="ghost" textColor={c.danger}
        onPress={() => confirmAction('Remover a prova?', 'Ela sai do seu histórico. A corrida continua no Strava.', 'Remover', async () => {
          try { await deleteResult(existing.id); await refreshResults(); router.replace('/races'); }
          catch (e: any) { notify('Não foi possível remover', e?.message ?? ''); }
        })} /> : null}
    </Screen>
  );
}
