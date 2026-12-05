import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  athleteModel, filterResults, fmtPace, fmtRaceTime, fmtShort, fmtTime, goalLabel, historyTotals, personalRecords, RACE_CATEGORIES, raceCalendar, raceCategory, raceDayLabel, raceMedals,
  type CalendarItem, type CalendarKind, type RaceCategory, type RaceResult, type ResultSort,
} from '@tvc/engine';
import { useState, type ReactNode } from 'react';
import { Btn, Card, Display, IconBtn, Notice, Row, Screen, Segmented, T, PageHeader } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { AchievementsCard, ProgressionCard } from '../../src/components/RaceHistoryParts';
import { useRaceResults } from '../../src/lib/raceHistory';
import { usePlan } from '../../src/state/PlanContext';
import { c, f, n1 } from '../../src/theme';

type Tab = 'next' | 'history' | 'calendar';
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MON = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const place = (r: { city?: string | null; country?: string | null }) => [r.city, r.country && r.country !== 'Brasil' ? r.country : null].filter(Boolean).join(', ');

/** Provas, em 3 partes: Próximas (alvo e B/C), Histórico (feitas, recordes, medalhas) e Calendário (o ano). */
export default function Races() {
  const { plan, today } = usePlan();
  const { results, error } = useRaceResults();
  const [tab, setTab] = useState<Tab>('next');
  if (!plan) return null;
  const items = raceCalendar(plan, results, today);
  const medals = raceMedals(results);
  return (
    <Screen>
      <PageHeader title="Provas" />
      <Segmented<Tab> options={[['next', 'Próximas'], ['history', `Histórico${results.length ? ` · ${results.length}` : ''}`], ['calendar', 'Calendário']]} value={tab} onChange={setTab} />
      {error ? <Notice tone="warn">{`Não foi possível carregar o histórico: ${error}`}</Notice> : null}
      {tab === 'next' ? <NextRaces items={items} />
        : tab === 'history' ? <HistoryTab results={results} medals={medals} />
        : <YearCalendar items={items} medals={medals} />}
    </Screen>
  );
}

/** Ação discreta no canto do título da seção ("+ Adicionar") */
function AddLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ fontFamily: f.semi, fontSize: 16, color: c.accent, marginTop: -2 }}>+</Text>
      <Text style={{ fontFamily: f.semi, fontSize: 12, color: c.ink }}>{label}</Text>
    </Pressable>
  );
}

/** Seção com título, subtítulo e espaço próprio */
function Section({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 10, marginTop: 8 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Display size={17}>{title}</Display>
          {subtitle ? <T muted size={12}>{subtitle}</T> : null}
        </View>
        {right}
      </Row>
      {children}
    </View>
  );
}

function NextRaces({ items }: { items: CalendarItem[] }) {
  const { plan, today } = usePlan();
  const p = plan!.profile;
  const m = athleteModel(p);
  const hasTarget = (p.goal ?? 'race') === 'race';
  const goal = m.goalMin ? `Meta ${fmtTime(m.goalMin)}` : `Previsão hoje ${fmtTime(m.predicted)}`;
  const where = place({ city: p.raceCity, country: p.raceCountry });
  const upcoming = items.filter(i => i.kind === 'B' || i.kind === 'C');
  const unrecorded = items.filter(i => i.kind === 'unrecorded');
  return (
    <>
      <Section title={hasTarget ? 'Prova alvo' : 'Seu objetivo'} subtitle={hasTarget ? 'Define o ciclo de treinos.' : undefined}>
        {hasTarget ? (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/race', params: { id: 'target' } })}>
            <Card highlight style={{ borderRadius: 24, padding: 18 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <PriorityBadge p="A" />
                <T muted size={12}>{raceDayLabel(p.raceDate, today)}</T>
              </Row>
              <Display size={24}>{p.raceName || (m.trail ? 'Prova de trail' : 'Prova alvo')}</Display>
              <T muted size={14}>{fmtShort(p.raceDate)} · {m.trail ? `${m.raceKm} km · ${m.dplus.toLocaleString('pt-BR')} m D+ · trail` : `${m.raceKm} km · rua`}{where ? ` · ${where}` : ''}</T>
              <Row style={{ justifyContent: 'space-between' }}>
                <T size={13} color={c.accent}>{goal}</T>
                <T muted size={13}>Editar ›</T>
              </Row>
            </Card>
          </Pressable>
        ) : (
          <Card highlight style={{ borderRadius: 24, padding: 18 }}>
            <Display size={22}>{goalLabel(p)}</Display>
            <T muted size={13}>{p.goal === 'maintain' ? 'Plano contínuo: o volume fica estável e os treinos se renovam a cada bloco de 4 semanas.'
              : p.goal === 'start' ? `Desafio final: correr 5 km em ${fmtShort(p.raceDate)}.`
              : `Tomada de tempo em ${fmtShort(p.raceDate)}.`}</T>
            <Btn label="Definir uma prova-alvo" icon="flag" onPress={() => router.push({ pathname: '/race', params: { id: 'target' } })} />
          </Card>
        )}
      </Section>

      {unrecorded.length ? (
        <Section title="Falta registrar" subtitle="Provas do plano que já passaram. Toque para guardar o resultado no histórico.">
          {unrecorded.map(i => <CalendarRow key={i.key} i={i} today={today} />)}
        </Section>
      ) : null}

      <Section title={hasTarget ? 'Provas no caminho' : 'Próximas provas'} subtitle="B: importante, com mini-polimento. C: de treino, entra no lugar do treino do dia."
        right={<AddLink label="Adicionar" onPress={() => router.push({ pathname: '/race', params: { id: 'new' } })} />}>
        {upcoming.length ? upcoming.map(i => <CalendarRow key={i.key} i={i} today={today} />) : (
          <View style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, gap: 4 }}>
            <T weight="semi">{hasTarget ? 'Nenhuma prova antes da alvo' : 'Nenhuma prova marcada'}</T>
            <T muted size={13}>Vai correr uma prova de preparação? Adicione para o plano se ajustar a ela.</T>
          </View>
        )}
      </Section>
    </>
  );
}

function HistoryTab({ results, medals }: { results: RaceResult[]; medals: Map<string, 1 | 2 | 3> }) {
  const prs = personalRecords(results);
  const t = historyTotals(results);
  const openNew = () => router.push({ pathname: '/race-result', params: { id: 'new' } });
  if (!results.length) return (
    <Section title="Seu histórico de provas" subtitle="Guarde as provas que você já correu: tempo, colocação, tênis e, com o Strava, o mapa e as parciais. Ele fica na sua conta, mesmo se você trocar de plano.">
      <Btn label="Registrar prova que já fiz" onPress={openNew} />
    </Section>
  );
  return (
    <>
      <Card>
        <Row style={{ justifyContent: 'space-around' }}>
          <BigNum value={String(t.count)} label={t.count === 1 ? 'prova' : 'provas'} />
          <BigNum value={t.km.toLocaleString('pt-BR')} label="km em provas" />
          {t.dplus ? <BigNum value={t.dplus.toLocaleString('pt-BR')} label="m de D+" /> : null}
          {t.ultras ? <BigNum value={String(t.ultras)} label={t.ultras === 1 ? 'ultra' : 'ultras'} /> : null}
        </Row>
      </Card>

      {prs.road.length || prs.longestTrail ? (
        <Section title="Recordes pessoais">
          <Card style={{ gap: 4 }}>
            {prs.road.map((r, i) => (
              <Pressable key={r.label} accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: r.resultId } })}
                style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}><T size={14} weight="semi">{r.label}</T><T muted size={12} numberOfLines={1}>{r.name} · {r.date.slice(0, 4)}</T></View>
                  <Text style={{ fontFamily: f.display, fontSize: 18, color: c.accent }}>{fmtRaceTime(r.timeSec)}</Text>
                </Row>
              </Pressable>
            ))}
            {prs.longestTrail ? (
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: prs.longestTrail!.id } })}
                style={{ paddingVertical: 8, borderTopWidth: prs.road.length ? 1 : 0, borderTopColor: c.lineSoft }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}><T size={14} weight="semi">Prova mais longa (trail)</T><T muted size={12} numberOfLines={1}>{prs.longestTrail.name} · {prs.longestTrail.date.slice(0, 4)}</T></View>
                  <Text style={{ fontFamily: f.display, fontSize: 18, color: c.ink }}>{n1(prs.longestTrail.km)} km</Text>
                </Row>
              </Pressable>
            ) : null}
          </Card>
        </Section>
      ) : null}

      <ProgressionCard results={results} />
      <AchievementsCard results={results} />
      <History results={results} medals={medals} onAdd={openNew} />
    </>
  );
}

function BigNum({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 2, paddingVertical: 4 }}>
      <Text style={{ fontFamily: f.display, fontSize: 22, color: c.ink }}>{value}</Text>
      <T muted size={11}>{label}</T>
    </View>
  );
}

/** Calendário do ano: provas feitas, passadas sem registro e as próximas (alvo, B, C). */
function YearCalendar({ items, medals }: { items: CalendarItem[]; medals: Map<string, 1 | 2 | 3> }) {
  const { today } = usePlan();
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([thisYear, ...items.map(i => Number(i.date.slice(0, 4)))])].sort();
  const nextUp = items.find(i => i.date >= today);
  const [year, setYear] = useState(() => (items.some(i => i.date.startsWith(String(thisYear))) || !nextUp ? thisYear : Number(nextUp.date.slice(0, 4))));
  const inYear = items.filter(i => i.date.startsWith(String(year)));
  const byMonth = MONTHS.map((_, m) => inYear.filter(i => Number(i.date.slice(5, 7)) === m + 1));
  const idx = years.indexOf(year);
  const done = inYear.filter(i => i.kind === 'done');
  return (
    <>
      <Card style={{ gap: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconBtn icon="back" label="Ano anterior" onPress={() => setYear(idx > 0 ? years[idx - 1] : year - 1)} />
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontFamily: f.display, fontSize: 22, color: c.ink }}>{year}</Text>
            <T muted size={12}>{done.length ? `${done.length} ${done.length === 1 ? 'feita' : 'feitas'}` : 'nenhuma feita'}{inYear.length - done.length ? ` · ${inYear.length - done.length} no calendário` : ''}</T>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Próximo ano" onPress={() => setYear(idx >= 0 && idx < years.length - 1 ? years[idx + 1] : year + 1)}
            style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, transform: [{ scaleX: -1 }] }}>
            <Icon name="back" size={18} color={c.ink} />
          </Pressable>
        </Row>
        {/* Ano em 12 colunas: um ponto por prova */}
        <View style={{ flexDirection: 'row' }}>
          {byMonth.map((list, m) => {
            const cur = year === thisYear && m === Number(today.slice(5, 7)) - 1;
            return (
              <View key={m} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 10, fontFamily: cur ? f.semi : f.body, color: cur ? c.accent : c.muted }}>{MON[m][0]}</Text>
                <View style={{ gap: 3, minHeight: 26, alignItems: 'center' }}>
                  {list.slice(0, 3).map(i => <View key={i.key} style={{ width: 8, height: 8, borderRadius: 4, ...dotStyle(i.kind) }} />)}
                </View>
              </View>
            );
          })}
        </View>
        <Row style={{ gap: 14, flexWrap: 'wrap' }}>
          <Legend style={dotStyle('done')} label="Feita" />
          <Legend style={dotStyle('target')} label="Alvo" />
          <Legend style={dotStyle('B')} label="B / C" />
          <Legend style={dotStyle('unrecorded')} label="Sem resultado" />
        </Row>
      </Card>

      {inYear.length ? byMonth.map((list, m) => list.length ? (
        <Section key={m} title={MONTHS[m]}>
          {list.map(i => <CalendarRow key={i.key} i={i} today={today} medal={i.resultId ? medals.get(i.resultId) : undefined} />)}
        </Section>
      ) : null) : (
        <View style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, gap: 6 }}>
          <T weight="semi">Nada em {year}</T>
          <T muted size={13}>{year < thisYear ? 'Registre as provas que você já correu na aba Histórico.' : 'Adicione as provas que pretende correr na aba Próximas.'}</T>
        </View>
      )}
    </>
  );
}

function Legend({ style, label }: { style: object; label: string }) {
  return <Row style={{ gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, ...style }} /><T muted size={11}>{label}</T></Row>;
}

function PriorityBadge({ p }: { p: 'A' | 'B' | 'C' }) {
  const bg = p === 'A' ? c.accent : p === 'B' ? c.mid : c.line;
  const label = p === 'A' ? 'PROVA ALVO' : p === 'B' ? 'PROVA B · IMPORTANTE' : 'PROVA C · TREINO';
  return <Text style={{ alignSelf: 'flex-start', fontFamily: f.semi, fontSize: 11, letterSpacing: 0.5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', backgroundColor: bg, color: p === 'C' ? c.ink : c.accentInk }}>{label}</Text>;
}

const SORTS: [ResultSort, string][] = [['recent', 'Recentes'], ['best', 'Melhores'], ['longest', 'Mais longas'], ['oldest', 'Antigas']];
const MEDAL = { 1: '#F5C542', 2: '#C9D1DB', 3: '#D08A4E' } as const;

/** Distância da prova num círculo; com medalha (1º, 2º, 3º da categoria), o círculo ganha a cor dela */
function DistBadge({ label, medal }: { label: string; medal?: 1 | 2 | 3 }) {
  return (
    <View accessibilityLabel={medal ? `${label}, ${medal}º melhor tempo` : label}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: medal ? MEDAL[medal] : 'transparent', borderWidth: medal ? 0 : 1.5, borderColor: c.line }}>
      <Text style={{ fontFamily: f.display, fontSize: label.length > 3 ? 11 : 13, color: medal ? '#14161A' : c.muted, letterSpacing: -0.2 }}>{label}</Text>
      {medal ? <Text style={{ fontFamily: f.semi, fontSize: 8, color: '#14161A', marginTop: -1 }}>{medal}º</Text> : null}
    </View>
  );
}

/** Medalha: 1º, 2º ou 3º melhor da categoria */
function Medal({ n }: { n: 1 | 2 | 3 }) {
  return (
    <View accessibilityLabel={`${n}º melhor na distância`} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: MEDAL[n], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: f.semi, fontSize: 11, color: '#1A1A1A' }}>{n}</Text>
    </View>
  );
}

/** Histórico de provas feitas: filtro por distância, ordenação e medalhas dos 3 melhores por categoria. */
function History({ results, medals, onAdd }: { results: RaceResult[]; medals: Map<string, 1 | 2 | 3>; onAdd: () => void }) {
  const [cat, setCat] = useState<RaceCategory | 'all'>('all');
  const [sort, setSort] = useState<ResultSort>('recent');
  const counts = new Map<RaceCategory, number>();
  for (const r of results) counts.set(raceCategory(r), (counts.get(raceCategory(r)) ?? 0) + 1);
  const cats = RACE_CATEGORIES.filter(x => counts.get(x.id));
  const list = filterResults(results, cat, sort);
  const t = historyTotals(list);
  const chip = (id: RaceCategory | 'all', label: string, n: number) => {
    const on = cat === id;
    return (
      <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setCat(id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : 'transparent' }}>
        <Text style={{ fontFamily: on ? f.semi : f.medium, fontSize: 13, color: on ? c.accent : c.ink }}>{label}</Text>
        <Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>{n}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: 12, marginTop: 8 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Display size={17}>Provas que você fez</Display>
          {cat !== 'all' ? <T muted size={12}>{t.count} {t.count === 1 ? 'prova' : 'provas'} · {t.km.toLocaleString('pt-BR')} km{t.dplus ? ` · ${t.dplus.toLocaleString('pt-BR')} m D+` : ''}</T> : null}
        </View>
        <AddLink label="Registrar" onPress={onAdd} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {chip('all', 'Todas', results.length)}
        {cats.map(x => chip(x.id, x.label, counts.get(x.id)!))}
      </ScrollView>
      <Row style={{ gap: 6 }}>
        {SORTS.map(([id, label]) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: sort === id }} onPress={() => setSort(id)} hitSlop={4}
            style={{ paddingHorizontal: 10, height: 30, borderRadius: 8, justifyContent: 'center', backgroundColor: sort === id ? c.line : 'transparent' }}>
            <Text style={{ fontFamily: sort === id ? f.semi : f.body, fontSize: 12, color: sort === id ? c.ink : c.muted }}>{label}</Text>
          </Pressable>
        ))}
      </Row>
      {sort === 'best' && (cat === 'all' || cat === 'trail' || cat === 'ultra' || cat === 'other') ? (
        <T muted size={11}>Na rua, vale o tempo. Em trail, ultra e outras distâncias, o ritmo por km-esforço (km + D+/100), que compara percursos diferentes.</T>
      ) : null}
      {list.map((r, idx) => {
        const pace = r.timeSec ? fmtPace(r.timeSec / 60 / r.km) : null;
        const where = place(r);
        // Por data: separador a cada ano
        const yearHead = (sort === 'recent' || sort === 'oldest') && (idx === 0 || list[idx - 1].date.slice(0, 4) !== r.date.slice(0, 4));
        const medal = medals.get(r.id);
        return (
          <View key={r.id} style={{ gap: 8 }}>
          {yearHead ? <Text style={{ fontFamily: f.display, fontSize: 15, color: c.muted, marginTop: idx ? 8 : 0 }}>{r.date.slice(0, 4)}</Text> : null}
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/race-result', params: { id: r.id } })}>
            <Card style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <DistBadge label={RACE_CATEGORIES.find(x => x.id === raceCategory(r))!.label} medal={medal} />
              <View style={{ flex: 1, gap: 2 }}>
                <T weight="semi" numberOfLines={2}>{r.name}</T>
                <T muted size={12} numberOfLines={1}>{r.date.slice(8, 10)}/{r.date.slice(5, 7)}/{r.date.slice(2, 4)} · {n1(r.km)} km{r.dplus ? ` · ${r.dplus.toLocaleString('pt-BR')} m D+` : ''}{where ? ` · ${where}` : ''}</T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={{ fontFamily: f.display, fontSize: 16, color: c.ink }}>{r.timeSec ? fmtRaceTime(r.timeSec) : '—'}</Text>
                {pace ? <T muted size={11}>{pace}/km</T> : null}
              </View>
            </Card>
          </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function dotStyle(k: CalendarKind) {
  if (k === 'done') return { backgroundColor: c.easy };
  if (k === 'target') return { backgroundColor: c.accent };
  if (k === 'unrecorded') return { borderWidth: 1.5, borderColor: c.mid, borderStyle: 'dashed' as const };
  return { borderWidth: 1.5, borderColor: k === 'B' ? c.mid : c.muted };
}

function CalendarRow({ i, today, medal }: { i: CalendarItem; today: string; medal?: 1 | 2 | 3 }) {
  const open = () => {
    if (i.kind === 'done') router.push({ pathname: '/race-result', params: { id: i.resultId! } });
    else if (i.kind === 'unrecorded') router.push({ pathname: '/race-result', params: { id: 'new', from: i.key } });
    else router.push({ pathname: '/race', params: { id: i.target ? 'target' : i.raceId! } });
  };
  const [, mm, dd] = i.date.split('-');
  const where = place(i);
  const right = i.kind === 'done' ? (i.timeSec ? fmtRaceTime(i.timeSec) : 'feita')
    : i.kind === 'unrecorded' ? 'registrar'
    : raceDayLabel(i.date, today);
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <Card highlight={i.kind === 'target'} style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, alignItems: 'center' }}>
          <Text style={{ fontFamily: f.display, fontSize: 20, color: c.ink }}>{Number(dd)}</Text>
          <Text style={{ fontFamily: f.semi, fontSize: 10, color: c.muted }}>{MON[Number(mm) - 1]}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <KindLabel k={i.kind} />
          <T weight="semi" numberOfLines={1}>{i.name}</T>
          <T muted size={12} numberOfLines={1}>{n1(i.km)} km{i.dplus ? ` · ${i.dplus.toLocaleString('pt-BR')} m D+` : ''} · {i.mode === 'trail' ? 'trail' : 'rua'}{where ? ` · ${where}` : ''}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {medal ? <Medal n={medal} /> : null}
          <T size={13} weight={i.kind === 'done' ? 'semi' : 'regular'} color={i.kind === 'done' ? c.ink : i.kind === 'unrecorded' ? c.mid : c.muted}>{right}</T>
        </View>
      </Card>
    </Pressable>
  );
}

function KindLabel({ k }: { k: CalendarKind }) {
  const [label, color] = k === 'done' ? ['FEITA', c.easy] : k === 'target' ? ['PROVA ALVO', c.accent] : k === 'B' ? ['B · IMPORTANTE', c.mid]
    : k === 'C' ? ['C · DE TREINO', c.muted] : ['SEM RESULTADO', c.mid];
  return <Text style={{ fontFamily: f.semi, fontSize: 10, letterSpacing: 0.5, color }}>{label}</Text>;
}
