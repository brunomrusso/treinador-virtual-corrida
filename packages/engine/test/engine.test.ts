import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlan, autoAdapt, moveSession, registerInjury, endInjury, setSessionStatus, updateProfile,
  isReleased, releaseDate, weekPlannedKm, vdotFrom, predictTime, weekday, addDays, type AthleteProfile,
} from '../src/index.ts';

const TODAY = '2026-11-30'; // segunda
const half: AthleteProfile = {
  level: 'int', years: 2, weeklyKm: 30, longestKm: 14, recentDist: 10, recentTime: '50:00', mode: 'road',
  goalDist: 21.1, raceDate: '2027-04-11', goalTime: '1:50:00', daysPerWeek: 4, availDays: [0, 1, 2, 3, 5, 6], longDay: 6, release: 'weekly',
};
const trailBeginner: AthleteProfile = {
  level: 'ini', weeklyKm: 0, mode: 'trail', trailKm: 21, trailDplus: 900, raceDate: '2027-03-14',
  daysPerWeek: 3, availDays: [1, 3, 5, 6], longDay: 5, release: 'monthly',
};
const marathonAdv: AthleteProfile = {
  level: 'adv', weeklyKm: 60, longestKm: 24, recentDist: 21.1, recentTime: '1:28:00', mode: 'road', goalDist: 42.2,
  goalTime: '3:05:00', raceDate: '2027-05-30', daysPerWeek: 6, availDays: [0, 1, 2, 3, 4, 5, 6], longDay: 6, release: 'weekly',
};
const all = (p: ReturnType<typeof createPlan>) => p.weeks.flatMap(w => w.sessions);

test('VDOT: 10 km em 50:00 ≈ 40 e a previsão volta ao mesmo tempo', () => {
  const v = vdotFrom(10, 50);
  assert.ok(v > 39 && v < 41, `vdot=${v}`);
  assert.ok(Math.abs(predictTime(v, 10) - 50) < 0.1);
});

test('plano cobre até a prova, com prova no último dia', () => {
  const p = createPlan(half, TODAY);
  const sessions = all(p);
  assert.equal(sessions.at(-1)!.type, 'race');
  assert.equal(sessions.at(-1)!.date, half.raceDate);
  assert.ok(sessions.every(s => s.date >= TODAY && s.date <= half.raceDate));
});

test('respeita dias por semana, dias disponíveis e dia do longão', () => {
  for (const prof of [half, trailBeginner, marathonAdv]) {
    const p = createPlan(prof, TODAY);
    for (const w of p.weeks.slice(0, -1)) {
      assert.ok(w.sessions.length <= prof.daysPerWeek);
      for (const s of w.sessions) assert.ok(prof.availDays.includes(weekday(s.date)), `${s.date} fora dos dias disponíveis`);
      const long = w.sessions.find(s => s.type === 'long');
      if (long) assert.equal(weekday(long.date), prof.longDay);
    }
  }
});

test('ids de treino são únicos', () => {
  const p = createPlan(marathonAdv, TODAY);
  const ids = all(p).map(s => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('progressão: nenhuma semana sobe mais de 15% (ou 2 km) sobre a última semana normal', () => {
  for (const prof of [half, marathonAdv, trailBeginner]) {
    const w = createPlan(prof, TODAY).weeks;
    // compara com a última semana que não foi de recuperação
    for (let i = 1; i < w.length; i++) {
      let j = i - 1; while (j > 0 && w[j].recovery) j--;
      assert.ok(w[i].target <= Math.max(w[j].target * 1.15, w[j].target + 2) + 0.5, `semana ${i}: ${w[j].target}→${w[i].target}`);
    }
  }
});

test('polimento reduz o volume antes da prova', () => {
  const w = createPlan(marathonAdv, TODAY).weeks;
  const peak = Math.max(...w.map(x => x.target));
  assert.ok(w.at(-2)!.target < peak && w.at(-1)!.target < w.at(-2)!.target);
});

test('trail: treinos têm D+ e o longão fala em km-esforço', () => {
  const p = createPlan(trailBeginner, TODAY);
  const long = all(p).find(s => s.type === 'long')!;
  assert.ok(long.dplus > 0);
  assert.match(long.steps[0], /km-esforço/);
});

test('iniciante com volume baixo começa com corrida/caminhada', () => {
  const p = createPlan(trailBeginner, TODAY);
  assert.ok(p.weeks[0].sessions.some(s => s.title === 'Corrida/caminhada'));
});

test('mudar dia: troca com treino existente e avisa dois fortes seguidos', () => {
  const p = createPlan(half, TODAY);
  const w = p.weeks[1];
  const q = w.sessions.find(s => s.type === 'quality')!;
  const long = w.sessions.find(s => s.type === 'long')!;
  const r = moveSession(p, q.id, addDays(long.date, -1));
  const nw = r.state.weeks[1];
  assert.equal(nw.sessions.find(s => s.id === q.id)!.date, addDays(long.date, -1));
  assert.ok(r.warning === null || /fortes/.test(r.warning));
  const swap = moveSession(p, q.id, long.date);
  assert.equal(swap.state.weeks[1].sessions.find(s => s.id === long.id)!.date, q.date);
  assert.ok(moveSession(p, q.id, addDays(w.start, 9)).error);
});

test('readaptação: semana com baixa aderência reduz as próximas', () => {
  let p = createPlan(half, TODAY);
  const w0 = p.weeks[0];
  p = setSessionStatus(p, w0.sessions[0].id, 'done');
  for (const s of w0.sessions.slice(1)) p = setSessionStatus(p, s.id, 'skipped');
  const before = p.weeks[1].target;
  const r = autoAdapt(p, '2026-12-08');
  assert.ok(r.adapted);
  assert.ok(r.state.weeks.find(w => w.start === '2026-12-07')!.target < before);
  assert.equal(r.state.weeks[0].sessions[0].status, 'done', 'histórico preservado');
});

test('readaptação: semana sem registros não derruba o plano', () => {
  const p = createPlan(half, TODAY);
  const r = autoAdapt(p, '2026-12-08');
  assert.equal(r.adapted, false);
  assert.equal(r.state.weeks[1].target, p.weeks[1].target);
});

test('lesão: pausa sem treinos até o retorno, volta reduzido e sem qualidade', () => {
  const p = createPlan(half, TODAY);
  const day = '2027-01-05';
  const s = registerInjury(p, day, { severity: 'moderada', days: 10, area: 'canela' });
  const ret = s.injury!.returnDate;
  assert.ok(all(s).filter(x => x.date >= day && x.date < ret).length === 0);
  const retWeek = s.weeks.find(w => w.start <= ret && addDays(w.start, 6) >= ret)!;
  assert.ok(retWeek.sessions.every(x => x.type !== 'quality'));
  const before = p.weeks.find(w => w.start === retWeek.start)!.target;
  assert.ok(retWeek.target < before);
  const back = endInjury(s, '2027-01-08');
  assert.ok(all(back).some(x => x.date >= '2027-01-08' && x.date < ret));
});

test('mudar dias disponíveis recalcula só o futuro', () => {
  let p = createPlan(half, TODAY);
  p = setSessionStatus(p, p.weeks[0].sessions[0].id, 'done');
  const s = updateProfile(p, '2026-12-03', { ...half, daysPerWeek: 3, availDays: [1, 3, 6] });
  assert.equal(s.weeks[0].sessions[0].status, 'done');
  for (const x of all(s).filter(x => x.date >= '2026-12-03' && x.type !== 'race')) assert.ok([1, 3, 6].includes(weekday(x.date)));
});

test('liberação semanal e mensal', () => {
  const w = createPlan(half, TODAY);
  assert.ok(isReleased(w, w.weeks[0], TODAY));
  assert.ok(!isReleased(w, w.weeks[1], TODAY));
  const m = createPlan({ ...half, release: 'monthly' }, TODAY);
  assert.ok(isReleased(m, m.weeks[3], TODAY));
  assert.ok(!isReleased(m, m.weeks[4], TODAY));
  assert.equal(releaseDate(m, m.weeks[4]), '2026-12-28');
});

test('volume planejado da semana bate com a soma dos treinos', () => {
  const p = createPlan(marathonAdv, TODAY);
  for (const w of p.weeks) assert.equal(w.planned, Math.round(weekPlannedKm(w) * 2) / 2);
});

test('persistência: toRows → fromRows devolve o mesmo estado', async () => {
  const { toRows, fromRows } = await import('../src/index.ts');
  let p = createPlan(half, TODAY);
  p = setSessionStatus(p, p.weeks[0].sessions[0].id, 'done', { realKm: 7, rpe: 5 });
  const r = toRows('id', p);
  // simula o Postgres devolvendo numeric como texto
  const back = fromRows(r.p_plan, r.p_weeks.map(w => ({ ...w, target_km: String(w.target_km) as any })), r.p_sessions.map(s => ({ ...s, km: String(s.km) as any })), r.p_events.map((e, i) => ({ ...e, seq: i })));
  assert.deepEqual(back.weeks.map(w => [w.target, w.sessions.map(s => [s.id, s.km, s.status])]), p.weeks.map(w => [w.target, w.sessions.map(s => [s.id, s.km, s.status])]));
  assert.equal(back.weeks[0].sessions[0].rpe, 5);
});
