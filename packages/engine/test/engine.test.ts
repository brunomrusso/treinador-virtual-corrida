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

const trailMixed: AthleteProfile = {
  level: 'int', weeklyKm: 35, longestKm: 18, recentDist: 21.1, recentTime: '1:50:00', mode: 'trail', trailKm: 55, trailDplus: 2000,
  raceName: 'KTR', raceDate: '2027-04-10', daysPerWeek: 4, availDays: [0, 1, 3, 5, 6], longDay: 5, release: 'weekly',
  trailDays: [5, 6], treadmill: true,
};

test('trail: treinos têm versões trilha, esteira e rua', async () => {
  const { TERRAINS } = await import('../src/index.ts');
  const p = createPlan(trailMixed, TODAY);
  const nonRace = all(p).filter(s => s.type !== 'race' && !s.test); // testes são sempre no plano, sem versões
  assert.ok(nonRace.every(s => s.variants && TERRAINS.every(t => s.variants![t]!.steps.length > 0)));
});

test('trail: terreno padrão segue os dias de trilha e a esteira', () => {
  const p = createPlan(trailMixed, TODAY);
  for (const s of all(p).filter(s => s.type !== 'race' && !s.test)) {
    const expected = [5, 6].includes(weekday(s.date)) ? 'trail' : 'treadmill';
    assert.equal(s.terrain, expected, `${s.date} ${s.title}`);
  }
  const noMill = createPlan({ ...trailMixed, treadmill: false }, TODAY);
  assert.ok(all(noMill).filter(s => s.type !== 'race' && !s.test && ![5, 6].includes(weekday(s.date))).every(s => s.terrain === 'road'));
});

test('trail: trocar o terreno do dia troca título, passos e km, e dá para voltar', async () => {
  const { setSessionTerrain } = await import('../src/index.ts');
  let p = createPlan(trailMixed, TODAY);
  const long = all(p).find(s => s.type === 'long' && s.dplus > 0)!;
  assert.equal(long.terrain, 'trail');
  p = setSessionTerrain(p, long.id, 'road');
  const road = all(p).find(s => s.id === long.id)!;
  assert.equal(road.title, 'Longão na rua');
  assert.ok(road.km > long.km, 'na rua o longão fica um pouco maior');
  p = setSessionTerrain(p, long.id, 'treadmill');
  assert.match(all(p).find(s => s.id === long.id)!.steps[0], /inclinação/);
  p = setSessionTerrain(p, long.id, 'trail');
  assert.deepEqual(all(p).find(s => s.id === long.id)!.steps, long.steps);
});

test('trail: aviso quando o longão cai em dia sem trilha', () => {
  const p = createPlan({ ...trailMixed, trailDays: [6] }, TODAY);
  assert.ok(p.warnings.some(w => /longão cai num dia sem acesso/.test(w)));
});

test('rua: planos de rua não ganham variantes de terreno', () => {
  assert.ok(all(createPlan(half, TODAY)).every(s => !s.variants && !s.terrain));
});

test('retomada: corredor experiente parado recomeça baixo, sobe rápido e chega a longões de ultra', () => {
  const base: AthleteProfile = { level: 'int', years: 10, weeklyKm: 0, mode: 'trail', trailKm: 55, trailDplus: 2000, raceDate: '2027-04-10',
    daysPerWeek: 4, availDays: [0, 1, 3, 5, 6], longDay: 5, release: 'weekly', trailDays: [5, 6], treadmill: true };
  const cold = createPlan(base, TODAY);
  const back = createPlan({ ...base, pastWeeklyKm: 50, longestEverKm: 42, monthsOff: 3 }, TODAY);
  const maxLong = (p: ReturnType<typeof createPlan>) => Math.max(...all(p).filter(s => s.type === 'long').map(s => s.km));
  assert.ok(back.weeks[0].target <= 25, 'recomeça com cautela');
  assert.ok(maxLong(back) >= 33, `longão máximo ${maxLong(back)}`);
  assert.ok(maxLong(back) > maxLong(cold));
  assert.ok(back.warnings.some(w => /Retomada/.test(w)));
  assert.ok(!back.warnings.some(w => /pouca margem/.test(w)));
});

test('retomada: quem não parou não é tratado como retomada', () => {
  const p = createPlan({ ...half, pastWeeklyKm: 32 }, TODAY);
  assert.ok(!p.warnings.some(w => /Retomada/.test(w)));
});

test('estatísticas e duração estimada', async () => {
  const { planStats, estimateMinutes, fmtDuration } = await import('../src/index.ts');
  let p = createPlan(half, TODAY);
  const first = p.weeks[0].sessions[0];
  p = setSessionStatus(p, first.id, 'done', { realKm: 8 });
  const st = planStats(p, '2026-12-08');
  assert.equal(st.doneKm, 8);
  assert.ok(st.adherence! > 0 && st.adherence! < 100);
  assert.ok(st.longestKm >= 18);
  const min = estimateMinutes(half, first);
  assert.ok(min > first.km * 5 && min < first.km * 8, `min=${min}`);
  assert.equal(fmtDuration(75), '1h15');
  assert.equal(fmtDuration(42), "40'");
});

test('strava: casa corridas com os treinos, soma no mesmo dia e não reaproveita', async () => {
  const { matchActivities } = await import('../src/index.ts');
  let p = createPlan(half, TODAY);
  const s0 = p.weeks[0].sessions[0];
  const acts = [
    { id: 1, date: s0.date, sportType: 'Run', km: 5, movingMin: 30, elevGain: 20 },
    { id: 2, date: s0.date, sportType: 'Run', km: 3.2, movingMin: 18, elevGain: 5 },
    { id: 3, date: s0.date, sportType: 'Ride', km: 40, movingMin: 90, elevGain: 300 },
  ];
  const r = matchActivities(p, acts, '2026-12-06');
  const done = r.state.weeks[0].sessions[0];
  assert.equal(done.status, 'done');
  assert.equal(done.realKm, 8.2);
  assert.equal(done.source, 'strava');
  assert.deepEqual(done.activityIds, [1, 2]);
  const again = matchActivities(r.state, acts, '2026-12-06');
  assert.equal(again.matched.length, 0, 'mesma atividade não é usada duas vezes');
});

test('strava: corrida um dia depois do previsto casa com o treino; sem treino perto fica sem par', async () => {
  const { matchActivities, addDays: add } = await import('../src/index.ts');
  const p = createPlan(half, TODAY);
  const s0 = p.weeks[0].sessions[0];
  const r = matchActivities(p, [{ id: 9, date: add(s0.date, 1), sportType: 'TrailRun', km: 6, movingMin: 40, elevGain: 100 }], '2026-12-06');
  assert.equal(r.matched[0].sessionId, s0.id);
  const lonely = matchActivities(p, [{ id: 10, date: '2026-12-25', sportType: 'Run', km: 6, movingMin: 40, elevGain: 0 }], '2026-12-26');
  assert.ok(lonely.unmatched.length + lonely.matched.length === 1);
});

test('strava: não sobrescreve treino marcado à mão', async () => {
  const { matchActivities } = await import('../src/index.ts');
  let p = createPlan(half, TODAY);
  const s0 = p.weeks[0].sessions[0];
  p = setSessionStatus(p, s0.id, 'done', { realKm: 7, feeling: 'ok' });
  const r = matchActivities(p, [{ id: 5, date: s0.date, sportType: 'Run', km: 9, movingMin: 50, elevGain: 0 }], '2026-12-06');
  assert.equal(r.state.weeks[0].sessions[0].realKm, 7);
});

test('feedback: dois treinos pesados seguram a progressão da semana seguinte', () => {
  let p = createPlan(half, TODAY);
  const w0 = p.weeks[0];
  for (const s of w0.sessions) p = setSessionStatus(p, s.id, 'done', { feeling: 'hard', rpe: 9 });
  const r = autoAdapt(p, '2026-12-08');
  assert.ok(r.adapted);
  const next = r.state.weeks.find(w => w.start === '2026-12-07')!;
  assert.ok(next.target <= Math.round(w0.target) + 1, `${w0.target} → ${next.target}`);
  assert.match(r.state.log[0].text, /pesaram/);
});

test('feedback: fazer a mais não acelera o plano', () => {
  let p = createPlan(half, TODAY);
  for (const s of p.weeks[0].sessions) p = setSessionStatus(p, s.id, 'done', { realKm: s.km * 1.5, feeling: 'ok' });
  const before = p.weeks[1].target;
  const r = autoAdapt(p, '2026-12-08');
  assert.equal(r.state.weeks[1].target, before);
  assert.match(r.state.log[0].text, /a mais/);
});

const withHr: AthleteProfile = { ...half, zones: { guide: 'hr', hrSource: 'lab', vt1Hr: 150, vt2Hr: 172, maxHr: 188, vt1Kmh: 10.5, vt2Kmh: 13.5 } };

test('zonas de FC: exame, teste de 30 min e estimativa', async () => {
  const { hrZones } = await import('../src/index.ts');
  const lab = hrZones(withHr.zones)!;
  assert.equal(lab[1].max, 150, 'teto da Z2 = 1º limiar');
  assert.equal(lab[3].max, 172, 'teto da Z4 = 2º limiar');
  for (let i = 1; i < 5; i++) assert.equal(lab[i].min, lab[i - 1].max + 1, 'zonas contíguas');
  const field = hrZones({ guide: 'hr', hrSource: 'field', lthr: 170 })!;
  assert.equal(field[3].max, 170);
  const est = hrZones({ guide: 'hr', hrSource: 'estimate', maxHr: 190, restHr: 50 })!;
  assert.equal(est[4].max, 190);
  assert.equal(hrZones({ guide: 'hr', hrSource: 'lab', vt1Hr: 170, vt2Hr: 150 }), null, 'dados inconsistentes não geram zonas');
});

test('zonas: exame com velocidades define o ritmo de limiar', async () => {
  const { athleteModel } = await import('../src/index.ts');
  assert.ok(Math.abs(athleteModel(withHr).paces.T - 60 / 13.5) < 0.001);
});

test('zonas: cada passo ganha uma zona e o alvo segue o guia do atleta', async () => {
  const { stepZones, targetLabel, isShortInterval } = await import('../src/index.ts');
  const p = createPlan(withHr, TODAY);
  const q = all(p).find(s => s.type === 'quality' && !s.test && /×/.test(s.steps[1]))!;
  const z = stepZones(withHr, q);
  assert.equal(z[0], 2, 'aquecimento');
  assert.ok(z[1]! >= 4, `principal ${q.steps[1]} → Z${z[1]}`);
  assert.equal(z[2], 1, 'desaquecimento');
  const easy = all(p).find(s => s.type === 'easy')!;
  assert.match(targetLabel(withHr, stepZones(withHr, easy)[0]!, easy.steps[0]), /Z2 · \d+–150 bpm/);
  assert.ok(isShortInterval('6 × 800 m em 4:20/km'));
  assert.ok(isShortInterval("8 × 1' forte"));
  assert.ok(!isShortInterval("3 × 8' em 4:45/km"));
  assert.match(targetLabel(withHr, 5, '6 × 800 m em 4:20/km'), /pelo ritmo/);
});

test('testes: agendados em semanas de recuperação, nunca no polimento', () => {
  const p = createPlan(marathonAdv, TODAY);
  const tests = p.weeks.filter(w => w.sessions.some(s => s.test));
  assert.ok(tests.length >= 1);
  for (const w of tests) { assert.ok(w.recovery || w.i === 0); assert.notEqual(w.phase, 3); }
  const noRace = createPlan({ ...half, recentTime: undefined, recentDist: undefined }, TODAY);
  assert.ok(noRace.weeks[0].sessions.some(s => s.test), 'sem prova recente: teste na 1ª semana');
});

test('testes: resultado melhor atualiza ritmos; pior não muda nada sem confirmação', async () => {
  const { previewTest, recordTest, athleteModel } = await import('../src/index.ts');
  const p = createPlan(half, TODAY); // 10 km em 50:00
  const better = previewTest(half, { km: 7.2, minutes: 30, avgHr: 168 });
  assert.ok(better.afterT < better.beforeT && !better.worse);
  const s2 = recordTest(p, '30min', { km: 7.2, minutes: 30, avgHr: 168 }, '2026-12-20', true);
  assert.ok(athleteModel(s2.profile).paces.T < athleteModel(half).paces.T);
  assert.equal(s2.profile.zones?.lthr, 168);
  assert.equal(s2.tests!.length, 1);
  const worse = previewTest(half, { km: 2.5, minutes: 15 });
  assert.ok(worse.worse);
  const s3 = recordTest(p, '3k', { km: 2.5, minutes: 15 }, '2026-12-20', false);
  assert.deepEqual(s3.profile, p.profile);
  assert.equal(s3.tests![0].applied, false);
});

test('FC: treino leve com FC média acima da Z2 gera alerta', async () => {
  const { hrCheck, matchActivities } = await import('../src/index.ts');
  const p = createPlan(withHr, TODAY);
  const easy = all(p).find(s => s.type === 'easy')!;
  const r = matchActivities(p, [{ id: 77, date: easy.date, sportType: 'Run', km: easy.km, movingMin: 50, elevGain: 0, avgHr: 162 }], '2026-12-31');
  const done = r.state.weeks.flatMap(w => w.sessions).find(s => s.id === easy.id)!;
  assert.equal(done.realAvgHr, 162);
  assert.match(hrCheck(withHr, done)!, /acima da Z2/);
});

test('testes: quem volta de pausa faz o teste inicial na 1ª semana de recuperação, não na 1ª semana', () => {
  const back: AthleteProfile = { level: 'int', years: 6, weeklyKm: 0, pastWeeklyKm: 50, monthsOff: 3, mode: 'road', goalDist: 21.1, raceDate: '2027-04-11', daysPerWeek: 4, availDays: [0, 1, 3, 5, 6], longDay: 6, release: 'weekly' };
  const p = createPlan(back, TODAY);
  assert.ok(!p.weeks[0].sessions.some(s => s.test));
  assert.ok(p.weeks[3].sessions.some(s => s.test));
});

test('provas: B tem mini-polimento antes e recuperação depois; aparece no lugar do treino do dia', async () => {
  const { saveRace, recoveryDays, addDays: add } = await import('../src/index.ts');
  const p = createPlan(marathonAdv, TODAY);
  const date = '2027-02-21'; // domingo
  const s = saveRace(p, TODAY, { id: 'meia', name: 'Meia de SP', date, mode: 'road', km: 21.1, priority: 'B' });
  const sessions = all(s);
  const race = sessions.find(x => x.date === date)!;
  assert.equal(race.type, 'race');
  assert.equal(race.raceId, 'meia');
  assert.equal(race.test, 'race', 'prova de rua pode recalibrar ritmos');
  assert.equal(sessions.filter(x => x.date === date).length, 1);
  for (const x of sessions.filter(x => x.date >= add(date, -2) && x.date < date)) assert.notEqual(x.type, 'quality');
  assert.ok(!sessions.some(x => x.date === add(date, 1)), 'dia seguinte de descanso');
  const rec = recoveryDays({ km: 21.1, priority: 'B' });
  for (const x of sessions.filter(x => x.date > add(date, 1) && x.date <= add(date, rec))) assert.equal(x.type, 'easy');
  assert.match(s.log[0].text, /Prova adicionada/);
});

test('provas: C entra como treino, sem cortar a semana', async () => {
  const { saveRace } = await import('../src/index.ts');
  const p = createPlan(half, TODAY);
  const date = '2027-01-10';
  const before = p.weeks.find(w => w.start <= date && w.start >= '2027-01-04')!;
  const s = saveRace(p, TODAY, { id: 'c1', name: '10K da cidade', date, mode: 'road', km: 10, priority: 'C' });
  const after = s.weeks.find(w => w.start === before.start)!;
  assert.ok(after.sessions.some(x => x.type === 'race' && x.date === date));
  assert.ok(after.planned >= before.planned * 0.5);
});

test('provas: editar e remover; editar a prova alvo recalcula o plano', async () => {
  const { saveRace, removeRace } = await import('../src/index.ts');
  let p = createPlan(half, TODAY);
  p = saveRace(p, TODAY, { id: 'x', name: 'Trail 21', date: '2027-02-07', mode: 'trail', km: 21, dplus: 900, priority: 'B' });
  p = saveRace(p, TODAY, { id: 'x', name: 'Trail 21', date: '2027-02-14', mode: 'trail', km: 21, dplus: 900, priority: 'B' });
  assert.equal(p.races!.length, 1);
  assert.ok(all(p).some(x => x.raceId === 'x' && x.date === '2027-02-14'));
  assert.ok(!all(p).some(x => x.raceId === 'x' && x.date === '2027-02-07'));
  assert.ok(!all(p).find(x => x.raceId === 'x')!.test, 'trail não recalibra ritmo');
  p = removeRace(p, TODAY, 'x');
  assert.ok(!all(p).some(x => x.raceId));
  const moved = updateProfile(p, TODAY, { ...p.profile, goalDist: 42.2, raceDate: '2027-05-30', raceName: 'Maratona' });
  assert.equal(all(moved).at(-1)!.date, '2027-05-30');
  assert.equal(all(moved).at(-1)!.km, 42.2);
});

test('provas: avisos de prova B perto da alvo', async () => {
  const { raceWarnings } = await import('../src/index.ts');
  assert.ok(raceWarnings(half, { id: 'a', name: '', date: '2027-04-04', mode: 'road', km: 10, priority: 'B' }).some(w => /polimento/.test(w)));
  assert.equal(raceWarnings(half, { id: 'a', name: '', date: '2027-02-04', mode: 'road', km: 10, priority: 'B' }).length, 0);
});

test('ajustes do treinador: o mesmo aviso no mesmo dia não se repete', () => {
  let p = createPlan(half, TODAY);
  p = updateProfile(p, TODAY, { ...p.profile, daysPerWeek: 3 });
  p = updateProfile(p, TODAY, { ...p.profile, daysPerWeek: 3 });
  assert.equal(p.log.filter(l => /rotina ou prova/.test(l.text)).length, 1);
  p = updateProfile(p, TODAY, p.profile, 'Zonas atualizadas.');
  assert.equal(p.log[0].text, 'Zonas atualizadas.');
});

test('persistência: avisos repetidos já gravados são juntados ao carregar', async () => {
  const { toRows, fromRows } = await import('../src/index.ts');
  const p = createPlan(half, TODAY);
  const dup = { ...p, log: [{ date: TODAY, kind: 'adapted' as const, text: 'X' }, { date: TODAY, kind: 'adapted' as const, text: 'X' }, ...p.log] };
  const r = toRows('id', dup);
  const back = fromRows(r.p_plan, r.p_weeks, r.p_sessions, r.p_events.map((e, i) => ({ ...e, seq: i })));
  assert.equal(back.log.filter(l => l.text === 'X').length, 1);
});

test('mapa: decodifica o trajeto do Strava e cabe na caixa', async () => {
  const { decodePolyline, projectRoutes } = await import('../src/index.ts');
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.deepEqual(pts, [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  const [line] = projectRoutes([pts], 300, 180);
  for (const [x, y] of line) { assert.ok(x >= 0 && x <= 300); assert.ok(y >= 0 && y <= 180); }
  assert.ok(line[0][1] > line[2][1], 'norte fica para cima');
});

// ---------- Evolução, "por que este treino?" e gravação só do que mudou ----------
import { progress, whySession, diffRows, toRows, recordTest as recordTestFn } from '../src/index.ts';

test('evolução: planejado × feito, sequência de semanas cumpridas e testes', () => {
  let st = createPlan(half, TODAY);
  const later = addDays(TODAY, 21); // 3 semanas depois (ainda na 4ª semana)
  // cumpre as semanas 1 e 2 inteiras, falha a 3ª
  for (const w of st.weeks.slice(0, 2)) for (const s of w.sessions) st = setSessionStatus(st, s.id, 'done', { realKm: s.km, realMin: 40 });
  const pr = progress(st, later);
  assert.equal(pr.weeks.length, 4);
  assert.ok(pr.weeks[0].complete && pr.weeks[1].complete && !pr.weeks[2].complete);
  assert.equal(pr.streak, 0, 'semana 3 terminou sem cumprir: sequência zera');
  assert.equal(pr.bestStreak, 2);
  assert.ok(pr.doneKm > 0 && pr.doneMin > 0 && pr.doneCount > 0);
  const p2 = progress(st, addDays(TODAY, 10));
  assert.equal(p2.streak, 2, 'semana em andamento já cumprida conta');
  assert.equal(progress(st, addDays(TODAY, 15)).streak, 2, 'semana em andamento ainda não cumprida não quebra a sequência');

  st = recordTestFn(st, '3k', { km: 3, minutes: 13 }, TODAY, true);
  st = recordTestFn(st, '3k', { km: 3, minutes: 12.5 }, addDays(TODAY, 8), true);
  const p3 = progress(st, addDays(TODAY, 10));
  assert.equal(p3.tests.length, 2);
  assert.ok(p3.thresholdChangePct! > 0, 'teste mais rápido = limiar melhorou');
});

test('por que este treino: explica tipo, fase e recuperação', () => {
  const st = createPlan(half, TODAY);
  const long = all(st).find(s => s.type === 'long')!;
  const why = whySession(st, long.id);
  assert.ok(why.some(x => /Longão/.test(x)));
  assert.ok(why.some(x => /Faltam \d+ semanas/.test(x)));
  const rec = st.weeks.find(w => w.recovery)!;
  assert.ok(whySession(st, rec.sessions[0].id).some(x => /recuperação/.test(x)));
  const q = all(st).find(s => s.type === 'quality' && !s.test)!;
  assert.ok(whySession(st, q.id).length >= 2);
  const trail = createPlan({ ...trailBeginner, level: 'int', weeklyKm: 30 }, TODAY);
  const tq = all(trail).find(s => s.type === 'quality' && !s.test)!;
  assert.ok(whySession(trail, tq.id)[0].length > 20);
  assert.deepEqual(whySession(st, 'nao-existe'), []);
});

test('gravação: só manda o que mudou', () => {
  const st = createPlan(half, TODAY);
  const full = diffRows('p1', null, st);
  assert.equal(full.p_sessions.length, toRows('p1', st).p_sessions.length);
  const s = all(st)[0];
  const next = setSessionStatus(st, s.id, 'done', { realKm: 7 });
  const d = diffRows('p1', st, next);
  assert.equal(d.p_sessions.length, 1);
  assert.equal(d.p_sessions[0].id, s.id);
  assert.equal(d.p_weeks.length, 0);
  assert.deepEqual(d.p_del_sessions, []);
  assert.equal(d.p_events, null);
  // readaptar o perfil troca os ids dos treinos futuros: novos entram, antigos saem
  const re = updateProfile(next, TODAY, { ...half, daysPerWeek: 5, availDays: [0, 1, 2, 3, 4, 5, 6] });
  const d2 = diffRows('p1', next, re);
  assert.ok(d2.p_sessions.length > 0 && d2.p_del_sessions.length > 0);
  assert.ok(d2.p_events !== null);
  assert.equal(diffRows('p1', re, re).p_sessions.length, 0);
});

import { decodePolyline as dec, encodePolyline, simplifyRoute, staticMapUrl } from '../src/index.ts';

test('mapa: codifica/decodifica trajeto, simplifica e monta URL do Mapbox dentro do limite', () => {
  const poly = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
  assert.equal(encodePolyline(dec(poly)), poly);
  const long: [number, number][] = Array.from({ length: 5000 }, (_, i) => [-22.7 + Math.sin(i / 300) * 0.05, -45.6 + i * 0.00002]);
  const s = simplifyRoute(long, 150);
  assert.ok(s.length <= 150 && s.length > 10);
  assert.deepEqual(s[0], long[0]); assert.deepEqual(s[s.length - 1], long[long.length - 1]);
  const url = staticMapUrl({ routes: [long, long], token: 'pk.test', style: 'outdoors', width: 360, height: 190 })!;
  assert.ok(url.startsWith('https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/'));
  assert.ok(url.length <= 8000 && /@2x\?padding=36&access_token=pk\.test$/.test(url));
  assert.equal(staticMapUrl({ routes: [], token: 'pk.x', style: 'dark', width: 300, height: 200 }), null);
  assert.equal(staticMapUrl({ routes: [long], token: '', style: 'dark', width: 300, height: 200 }), null);
});

import { lapsAreUseful, splitPace, splitSummary } from '../src/index.ts';

test('parciais: ritmo, mais rápida/lenta e voltas úteis', () => {
  const km = (sec: number, hr: number | null = 150) => ({ km: 1, sec, elev: 0, hr });
  const splits = [km(330), km(300), km(310, 160), { km: 0.2, sec: 50, elev: 0, hr: 170 }];
  assert.equal(splitPace(km(300)), 5);
  const sm = splitSummary(splits)!;
  assert.equal(sm.fastest, 1); assert.equal(sm.slowest, 0, 'pedaço final curto não conta como mais rápido/lento');
  assert.ok(sm.avgHr! > 150 && sm.avgHr! < 160);
  assert.equal(splitSummary([]), null);
  assert.equal(lapsAreUseful([km(300), km(305), { km: 0.4, sec: 120, elev: 0, hr: null }]), false, 'auto-lap de 1 km');
  assert.equal(lapsAreUseful([{ km: 2, sec: 700, elev: 0, hr: null }, { km: 0.8, sec: 180, elev: 0, hr: null }, { km: 0.2, sec: 90, elev: 0, hr: null }]), true);
  assert.equal(lapsAreUseful([km(300)]), false);
});

import { profileStats } from '../src/index.ts';

test('altimetria: mínimo, máximo, subida e descida com filtro de ruído', () => {
  const st = profileStats([[0, 700], [0.5, 701], [1, 720], [1.5, 710], [2, 750], [2.5, 749], [3, 700]])!;
  assert.equal(st.min, 700); assert.equal(st.max, 750);
  assert.equal(st.gain, 60); assert.equal(st.loss, 60);
  assert.equal(st.km, 3);
  assert.equal(profileStats([[0, 1]]), null);
  // voltas de tiro: pedaços de 160 m contam como mais rápidos com minKm menor
  const laps = [{ km: 1, sec: 375, elev: 0, hr: null }, { km: 0.16, sec: 45, elev: 0, hr: null }, { km: 0.18, sec: 75, elev: 0, hr: null }];
  assert.equal(splitSummary(laps)!.fastest, 0);
  assert.equal(splitSummary(laps, 0.1)!.fastest, 1);
});

import { lapTargets, hardPaceRange } from '../src/index.ts';

test('voltas: separa tiros das recuperações e compara com o alvo', () => {
  const lap = (km: number, sec: number) => ({ km, sec, elev: 0, hr: null });
  // aquecimento 1 km 6:15, 4 tiros de 400 m (~4:30/km), recuperações 200 m lentas
  const laps = [lap(1, 375), lap(0.4, 108), lap(0.2, 90), lap(0.4, 106), lap(0.2, 92), lap(0.4, 120), lap(0.2, 88), lap(0.4, 100), lap(1, 380)];
  const t = lapTargets(laps, { fast: 4.4, slow: 4.6 })!;
  assert.equal(t.workCount, 4);
  assert.deepEqual(t.work, [false, true, false, true, false, true, false, true, false]);
  assert.equal(t.status[5], 'slow');  // 5:00/km
  assert.equal(t.status[7], 'fast');  // 4:10/km
  assert.equal(t.okCount, 2);
  // sem ritmo-alvo (treino por esforço): separa os tiros, mas não dá veredito
  const e = lapTargets(laps, null)!;
  assert.equal(e.mode, 'effort');
  assert.equal(e.workCount, 4);
  assert.ok(e.status.every(x => x === null));
  assert.equal(lapTargets([lap(1, 300), lap(1, 302), lap(1, 305)], { fast: 4.9, slow: 5.1 }), null, 'sem tiros');
  const st = createPlan(half, TODAY);
  const q = all(st).find(s => s.type === 'quality' && !s.test)!;
  const r = hardPaceRange(st.profile, q)!;
  assert.ok(r.fast > 2.5 && r.slow < 8 && r.fast <= r.slow);
});

test('voltas: parada longa no meio não transforma recuperações em tiros (subidas em ladeira)', () => {
  const lap = (km: number, mmss: string) => { const [m, s] = mmss.split(':').map(Number); return { km, sec: Math.round((m * 60 + s) * km), elev: 0, hr: null }; };
  const laps = [lap(1, '6:15'), lap(0.35, '7:11'), lap(0.16, '4:41'), lap(0.17, '7:04'), lap(0.17, '4:25'), lap(0.19, '6:24'),
    lap(0.16, '4:41'), lap(0.18, '6:46'), lap(0.16, '4:41'), lap(0.18, '6:29'), lap(0.16, '4:41'), lap(0.18, '6:40'),
    lap(0.16, '4:41'), lap(0.17, '6:58'), lap(0.16, '4:41'), lap(0.18, '11:18'), lap(0.17, '4:25'), lap(0.18, '7:08'),
    lap(0.16, '4:41'), lap(0.18, '7:02'), lap(0.16, '4:41'), lap(1.2, '6:20')];
  const t = lapTargets(laps, null)!;
  assert.equal(t.workCount, 10);
  assert.equal(t.work[0], false); assert.equal(t.work[15], false); assert.equal(t.work[4], true);
  assert.ok(t.spreadPct >= 5 && t.spreadPct <= 7);
});

import { isStop } from '../src/index.ts';

test('voltas: pausa parada aparece, mas não conta como tiro nem no ritmo médio', () => {
  const lap = (km: number, sec: number) => ({ km, sec, elev: 0, hr: null });
  const laps = [lap(1, 375), lap(0.16, 45), lap(0.18, 75), lap(0.16, 45), lap(0.01, 90), lap(0.16, 44), lap(1, 380)];
  assert.ok(isStop(laps[4]));
  const t = lapTargets(laps, null)!;
  assert.equal(t.work[4], false);
  assert.equal(t.workCount, 3);
  const sm = splitSummary(laps, 0.1)!;
  assert.ok(sm.avgPace < 7, 'os 90 s parado não deixam a média absurda');
});

import { hrStats, pointAt } from '../src/index.ts';

test('FC da corrida: média por tempo, tempo em zona e cursor', () => {
  // 10 pontos, 60 s cada; 5 em 140 bpm (Z2) e 5 em 170 bpm (Z4)
  const p = Array.from({ length: 10 }, (_, i) => [i * 0.2, 700 + i, i < 5 ? 140 : 170, i * 60] as [number, number, number, number]);
  const zones = [{ min: 0, max: 130 }, { min: 131, max: 150 }, { min: 151, max: 165 }, { min: 166, max: 178 }, { min: 179, max: 220 }];
  const h = hrStats(p, zones)!;
  assert.equal(h.min, 140); assert.equal(h.max, 170);
  assert.ok(h.avg > 150 && h.avg < 160);
  assert.equal(h.timeInZone![1], 300); assert.equal(h.timeInZone![3], 240, 'último ponto não tem intervalo depois dele');
  assert.equal(hrStats(p.map(x => [x[0], x[1], null, x[3]] as any)), null, 'sem FC');
  assert.equal(pointAt(p, 0.53), 3); assert.equal(pointAt(p, 5), 9); assert.equal(pointAt([], 1), -1);
  // perfil antigo [km, alt] continua funcionando na altimetria
  assert.equal(profileStats([[0, 700], [1, 710]] as any)!.gain, 10);
});

import { detectTerrain, backfillTerrain, setRealTerrain, matchActivities as matchActs } from '../src/index.ts';

test('terreno detectado pelo Strava: trilha, esteira, rua e palpite', () => {
  const a = (o: Partial<import('../src/index.ts').Activity>) => ({ id: 1, date: TODAY, sportType: 'Run', km: 8, movingMin: 45, elevGain: 40, hasGps: true, ...o });
  assert.deepEqual(detectTerrain([a({ sportType: 'TrailRun' })]), { terrain: 'trail', guess: null });
  assert.deepEqual(detectTerrain([a({ sportType: 'VirtualRun' })]), { terrain: 'treadmill', guess: null });
  assert.deepEqual(detectTerrain([a({ hasGps: false })]), { terrain: 'treadmill', guess: null });
  assert.deepEqual(detectTerrain([a({ trainer: true })]), { terrain: 'treadmill', guess: null });
  assert.deepEqual(detectTerrain([a({})]), { terrain: 'road', guess: null });
  assert.deepEqual(detectTerrain([a({ elevGain: 300 })]), { terrain: 'road', guess: 'trail' }, '37 m/km numa corrida comum');

  let st = createPlan(half, TODAY);
  const s = all(st)[0];
  const r = matchActs(st, [a({ id: 9, date: s.date, sportType: 'TrailRun' })], s.date);
  const done = all(r.state).find(x => x.id === s.id)!;
  assert.equal(done.realTerrain, 'trail');
  // treino ligado antes da detecção: preenche depois
  const old = { ...r.state, weeks: r.state.weeks.map(w => ({ ...w, sessions: w.sessions.map(x => (x.id === s.id ? { ...x, realTerrain: null } : x)) })) };
  assert.equal(all(backfillTerrain(old, [a({ id: 9, sportType: 'TrailRun' })])).find(x => x.id === s.id)!.realTerrain, 'trail');
  assert.equal(backfillTerrain(r.state, [a({ id: 9 })]), r.state, 'nada a preencher: mesmo objeto');
  const fixed = setRealTerrain(r.state, s.id, 'road');
  assert.equal(all(fixed).find(x => x.id === s.id)!.realTerrain, 'road');
  // persistência
  const rows = toRows('p', fixed);
  assert.equal(rows.p_sessions.find(x => x.id === s.id)!.real_terrain, 'road');
});

import { paceSeries, percentile, splitRanges } from '../src/index.ts';

test('mapa: ritmo por ponto, percentis e trechos das voltas', () => {
  // 1 ponto a cada 50 m, 15 s cada → 5:00/km
  const p = Array.from({ length: 40 }, (_, i) => [i * 0.05, 700, 150, i * 15, -23, -46] as any);
  const ps = paceSeries(p);
  assert.ok(ps.every(x => x != null && Math.abs(x - 5) < 0.01));
  assert.equal(paceSeries([[0, 1, null, 0], [0.01, 1, null, 100]] as any)[0], null, 'trecho curto/parado');
  assert.equal(percentile([3, null, 1, 2], 0), 1); assert.equal(percentile([3, 1, 2], 1), 3); assert.equal(percentile([], 0.5), null);
  assert.deepEqual(splitRanges([{ km: 1, sec: 300, elev: 0, hr: null }, { km: 0.5, sec: 150, elev: 0, hr: null }]), [{ from: 0, to: 1 }, { from: 1, to: 1.5 }]);
});

import { canCloseWeekEarly, closeWeeks, isReleased as released } from '../src/index.ts';

test('domingo 19h: fecha a semana e libera a próxima só sem treino pendente no dia', () => {
  let st = createPlan({ ...half, availDays: [0, 2, 4, 6], longDay: 6 }, TODAY);
  const w0 = st.weeks[0], sunday = addDays(w0.start, 6), next = st.weeks[1];
  for (const s of w0.sessions.filter(s => s.date < sunday)) st = setSessionStatus(st, s.id, 'done', { realKm: s.km });
  const sundayRun = w0.sessions.find(s => s.date === sunday)!;
  assert.ok(sundayRun, 'tem treino no domingo');
  assert.equal(canCloseWeekEarly(st, sunday, 18), false, 'antes das 19h');
  assert.equal(canCloseWeekEarly(st, sunday, 20), false, 'longão de domingo ainda pendente');
  assert.equal(released(st, next, sunday), false);
  st = setSessionStatus(st, sundayRun.id, 'done', { realKm: sundayRun.km });
  assert.equal(canCloseWeekEarly(st, sunday, 21), true);
  const r = closeWeeks(st, sunday, 21);
  assert.ok(r.state.evaluated.includes(w0.start));
  assert.equal(released(r.state, r.state.weeks[1], sunday), true, 'próxima semana liberada no domingo à noite');
  assert.equal(canCloseWeekEarly(r.state, sunday, 22), false, 'já fechada');
  assert.equal(closeWeeks(st, sunday, 10).state.evaluated.includes(w0.start), false, 'de manhã não fecha');
});

import { goalOf, goalLabel, extendRolling, dropTargetRace, cycleEnd, ROLLING_WEEKS, START_WEEKS } from '../src/index.ts';

test('objetivo manter: sem prova nem polimento, volume estável, estende sozinho', () => {
  const p: AthleteProfile = { ...half, goal: 'maintain', maintainKm: 30, goalDist: 10, raceName: undefined, goalTime: undefined, raceDate: cycleEnd(TODAY, ROLLING_WEEKS) };
  const st = createPlan(p, TODAY);
  assert.equal(st.weeks.length, ROLLING_WEEKS);
  assert.ok(!all(st).some(s => s.type === 'race'), 'sem dia de prova');
  assert.ok(!st.weeks.some(w => w.phase === 3), 'sem polimento');
  assert.ok(Math.max(...st.weeks.map(w => w.target)) <= 31, 'não passa do volume de manutenção');
  assert.ok(st.weeks.some(w => w.recovery), 'tem semanas mais leves');
  assert.equal(goalLabel(p), 'Manter o condicionamento');
  assert.equal(extendRolling(st, TODAY), st, 'ainda longe do fim: nada muda');
  const later = addDays(TODAY, 7 * 8);
  const ext = extendRolling(st, later);
  assert.ok(ext.profile.raceDate > st.profile.raceDate && ext.weeks.length > st.weeks.length, 'estendeu o horizonte');
});

test('objetivo evoluir: termina numa tomada de tempo registrável', () => {
  const p: AthleteProfile = { ...half, goal: 'improve', goalDist: 10, raceName: undefined, raceDate: cycleEnd(TODAY, 10) };
  const st = createPlan(p, TODAY);
  const last = all(st).at(-1)!;
  assert.equal(last.type, 'race'); assert.equal(last.test, 'race');
  assert.match(last.title, /Tomada de tempo: 10 km/);
  assert.equal(goalOf(p), 'improve');
  assert.ok(whySession(st, last.id)[0].includes('tomada de tempo'));
});

test('objetivo começar a correr: corrida/caminhada progressiva até correr contínuo', () => {
  const p: AthleteProfile = { ...half, level: 'ini', goal: 'start', goalDist: 5, weeklyKm: 0, recentTime: undefined, recentDist: undefined, raceName: undefined, goalTime: undefined, daysPerWeek: 3, availDays: [1, 3, 5], longDay: 5, raceDate: cycleEnd(TODAY, START_WEEKS) };
  const st = createPlan(p, TODAY);
  assert.ok(!all(st).some(s => s.type === 'quality'), 'sem treino de qualidade');
  const first = st.weeks[0].sessions[0], late = st.weeks[START_WEEKS - 2].sessions[0];
  assert.equal(first.title, 'Corrida/caminhada');
  assert.match(first.steps[1], /^\d+ × \(1' correndo/);
  assert.equal(late.title, 'Corrida contínua');
  const last = all(st).at(-1)!;
  assert.match(last.title, /Desafio final: 5 km/);
});

test('cancelar a prova-alvo no meio do ciclo: segue em manutenção sem perder o histórico', () => {
  let st = createPlan(half, TODAY);
  const s0 = all(st)[0];
  st = setSessionStatus(st, s0.id, 'done', { realKm: s0.km });
  const today = addDays(TODAY, 14);
  const d = dropTargetRace(st, today);
  assert.equal(d.profile.goal, 'maintain');
  assert.equal(d.profile.raceName, undefined);
  assert.equal(all(d).find(x => x.id === s0.id)?.status, 'done', 'histórico mantido');
  assert.ok(!all(d).some(x => x.type === 'race' && x.date > today), 'sem prova no futuro');
  assert.ok(d.log[0].text.startsWith('Prova-alvo cancelada'));
  assert.ok((d.profile.maintainKm ?? 0) >= 8);
});

import { otherActivities, sportLabel } from '../src/index.ts';

test('outros esportes: aparecem à parte e não marcam treino de corrida', () => {
  const a = (o: Partial<import('../src/index.ts').Activity>) => ({ id: 1, date: TODAY, sportType: 'Run', km: 8, movingMin: 45, elevGain: 0, hasGps: true, ...o });
  const acts = [a({ id: 1, sportType: 'WeightTraining', km: 0, movingMin: 50 }), a({ id: 2, sportType: 'Ride', km: 30 }), a({ id: 3 }), a({ id: 4, sportType: 'Swim', date: addDays(TODAY, 9) })];
  assert.deepEqual(otherActivities(acts, TODAY, addDays(TODAY, 6)).map(x => x.id), [1, 2]);
  assert.equal(sportLabel('WeightTraining'), 'Musculação'); assert.equal(sportLabel('Ride'), 'Pedal'); assert.equal(sportLabel('SomethingNew'), 'Something New');
  const st = createPlan(half, TODAY);
  const r = matchActs(st, [a({ id: 9, sportType: 'WeightTraining', date: all(st)[0].date })], all(st)[0].date);
  assert.equal(r.matched.length, 0, 'musculação não marca treino de corrida');
});

import { athleteModel as model, applyDetraining, estimateVdotFromRuns, fitnessLabel, applyFitnessEstimate, stravaFitnessSuggestion } from '../src/index.ts';

test('nível: pausa desconta os ritmos até um teste; origem do limiar; estimativa pelo Strava', () => {
  const back: AthleteProfile = { ...half, level: 'adv', recentTime: undefined, recentDist: undefined, monthsOff: 3, pastWeeklyKm: 60, weeklyKm: 10 };
  const m = model(back);
  assert.equal(m.baseVdot, 50); assert.ok(Math.abs(m.vdot - 45.5) < 0.01, '3 meses: 9% a menos');
  assert.ok(m.paces.T > model({ ...back, monthsOff: 0 }).paces.T, 'limiar mais lento depois da pausa');
  assert.equal(model({ ...back, monthsOff: 12 }).detrain, 0.85, 'limite de 15%');
  assert.match(fitnessLabel(back).text, /Estimado pelo nível \(avançado\) · descontada a pausa de 3 meses/);
  const st = createPlan(back, TODAY);
  assert.equal(st.profile.detrainNoted, true, 'plano novo já nasce descontado');
  assert.equal(applyDetraining(st, TODAY), st);
  // plano antigo (sem o aviso): ajusta uma vez
  const old = { ...st, profile: { ...st.profile, detrainNoted: undefined } };
  const adj = applyDetraining(old, TODAY);
  assert.ok(adj.profile.detrainNoted && adj.log[0].text.startsWith('Ritmos ajustados à sua pausa'));
  // teste depois da volta: a pausa não desconta mais
  const tested = recordTestFn(adj, '3k', { km: 3, minutes: 12.5 }, addDays(TODAY, 21), true);
  assert.equal(model(tested.profile).detrain, 1);
  assert.match(fitnessLabel(tested.profile).text, /^Do teste de avaliação/);
  // Strava: corridas com FC → VDOT
  const zones = { guide: 'hr' as const, maxHr: 185 };
  const run = (i: number, km: number, min: number, hr: number) => ({ id: i, date: addDays(TODAY, -i), sportType: 'Run', km, movingMin: min, elevGain: 20, avgHr: hr, hasGps: true });
  const acts = [run(1, 8, 44, 150), run(3, 10, 54, 152), run(5, 6, 33, 148), run(8, 12, 66, 155)];
  const est = estimateVdotFromRuns(acts, zones, TODAY)!;
  assert.ok(est && est.runs === 4 && est.vdot > 35 && est.vdot < 55, `vdot ${est?.vdot}`);
  assert.equal(estimateVdotFromRuns(acts, { guide: 'hr' }, TODAY), null, 'sem FC máxima não estima');
  const withZones = { ...st, profile: { ...st.profile, zones } };
  const sug = stravaFitnessSuggestion(withZones, acts, TODAY);
  if (sug) {
    const applied = applyFitnessEstimate(withZones, TODAY, sug.vdot);
    assert.match(fitnessLabel(applied.profile).text, /Strava/);
    assert.equal(stravaFitnessSuggestion(applied, acts, TODAY), null, 'depois de aplicar, não sugere de novo');
  }
});

import { restoreLostMoved, regenerate as regen, weekEnd as wEnd } from '../src/index.ts';

test('regenerar no meio da semana mantém o treino mudado de dia; conserto recoloca o que sumiu', () => {
  const back: AthleteProfile = { ...half, level: 'adv', recentTime: undefined, recentDist: undefined, monthsOff: 3, pastWeeklyKm: 60, weeklyKm: 20 };
  const st = createPlan(back, TODAY);
  const w = st.weeks[2];
  const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
  const s = w.sessions.find(x => x.type !== 'long' && days.some(d => d > x.date && !w.sessions.some(y => y.date === d)))!;
  assert.ok(s, 'semana com um dia livre depois de um treino');
  const free = days.find(d => d > s.date && !w.sessions.some(y => y.date === d))!;
  const moved = moveSession(st, s.id, free).state;
  const n = moved.weeks[2].sessions.length;
  // regenera no dia livre (o dia original já passou): o treino continua lá
  const r = regen(moved, free, { kind: 'adapted', text: 'Ritmos ajustados à sua pausa de 3 meses: teste' });
  const wk = r.weeks.find(x => x.start === w.start)!;
  assert.ok(wk.sessions.some(x => x.date === free && x.type === s.type), 'treino mudado de dia não some');
  assert.equal(wk.sessions.length, n);
  // estado quebrado pela versão antiga: sem o treino; o conserto recoloca hoje, uma vez só
  const broken = { ...r, weeks: r.weeks.map(x => (x.start !== w.start ? x : { ...x, sessions: x.sessions.filter(y => y.date !== free) })) };
  const fixed = restoreLostMoved(broken, free);
  const fw = fixed.weeks.find(x => x.start === w.start)!;
  assert.ok(fw.sessions.some(x => x.date === free && x.type === s.type), 'conserto recoloca o treino');
  assert.equal(fw.sessions.length, n);
  assert.equal(restoreLostMoved(fixed, free), fixed, 'roda uma vez só');
  assert.ok(wEnd(w.start) >= free);
});

import { raceCalendar, personalRecords, isPersonalRecord, parseRaceTime, fmtRaceTime, type RaceResult } from '../src/index.ts';

test('histórico e calendário de provas: junta plano e histórico sem repetir; recordes; tempos', () => {
  const st = createPlan({ ...half, raceName: 'Meia do Rio', raceCity: 'Rio de Janeiro', raceCountry: 'Brasil' }, TODAY);
  const withB = { ...st, races: [{ id: 'b1', name: '10k Teste', date: addDays(TODAY, 20), mode: 'road' as const, km: 10, priority: 'B' as const, city: 'Niterói' }] };
  const hist: RaceResult[] = [
    { id: 'h1', date: '2025-05-10', name: '10k A', mode: 'road', km: 10, dplus: 0, timeSec: 2700 },
    { id: 'h2', date: '2025-09-10', name: '10k B', mode: 'road', km: 10.05, dplus: 0, timeSec: 2580 },
    { id: 'h3', date: '2025-07-01', name: 'Ultra', mode: 'trail', km: 55, dplus: 2000, timeSec: 36000 },
  ];
  const cal = raceCalendar(withB, hist, TODAY);
  assert.deepEqual(cal.map(x => x.kind), ['done', 'done', 'done', 'B', 'target']);
  assert.equal(cal.at(-1)!.city, 'Rio de Janeiro');
  // passou a data da B sem resultado → "sem registro"; registrando no histórico, não repete
  const later = addDays(TODAY, 25);
  assert.equal(raceCalendar(withB, hist, later).find(x => x.raceId === 'b1')!.kind, 'unrecorded');
  const rec = [...hist, { id: 'h4', date: addDays(TODAY, 20), name: '10k Teste', mode: 'road' as const, km: 10, dplus: 0, timeSec: 2500 }];
  assert.equal(raceCalendar(withB, rec, later).filter(x => x.date === addDays(TODAY, 20)).length, 1);
  const pr = personalRecords(rec);
  assert.equal(pr.road.length, 1); assert.equal(pr.road[0].timeSec, 2500); assert.equal(pr.longestTrail!.id, 'h3');
  assert.equal(isPersonalRecord(rec[3], rec), '10 km');
  assert.equal(isPersonalRecord(hist[0], hist), null);
  assert.equal(parseRaceTime('1:45:12'), 6312);
  assert.equal(parseRaceTime('48:30', 10), 2910);
  assert.equal(parseRaceTime('1:45', 21.1), 6300);
  assert.equal(fmtRaceTime(6312), '1:45:12'); assert.equal(fmtRaceTime(2910), '48:30');
});

import { raceCategory, raceMedals, filterResults, historyTotals } from '../src/index.ts';

test('histórico: categorias, medalhas por categoria, filtro e ordenação', () => {
  const r = (id: string, date: string, mode: 'road' | 'trail', km: number, timeSec: number | null, dplus = 0): RaceResult => ({ id, date, name: id, mode, km, dplus, timeSec });
  const list = [
    r('a', '2024-01-01', 'road', 10, 2800), r('b', '2024-05-01', 'road', 10.1, 2600), r('c', '2025-01-01', 'road', 10, 2700),
    r('d', '2025-06-01', 'road', 9.95, 2900), r('e', '2025-07-01', 'trail', 55, 36000, 2000), r('f', '2025-08-01', 'road', 50, 18000),
    r('g', '2025-09-01', 'trail', 21, 9000, 1200), r('h', '2025-10-01', 'trail', 25, null, 900), r('i', '2025-11-01', 'road', 15, 4500),
  ];
  assert.deepEqual(['a', 'e', 'f', 'g', 'i'].map(id => raceCategory(list.find(x => x.id === id)!)), ['10k', 'ultra', 'ultra', 'trail', 'other']);
  const m = raceMedals(list);
  assert.equal(m.get('b'), 1); assert.equal(m.get('c'), 2); assert.equal(m.get('a'), 3); assert.equal(m.get('d'), undefined);
  assert.equal(m.get('h'), undefined, 'sem tempo, sem medalha');
  assert.ok(m.get('e') && m.get('f'));
  assert.deepEqual(filterResults(list, '10k', 'best').map(x => x.id), ['b', 'c', 'a', 'd']);
  assert.equal(filterResults(list, 'all', 'recent')[0].id, 'i');
  assert.equal(filterResults(list, 'all', 'longest')[0].id, 'e');
  const t = historyTotals(list);
  assert.equal(t.count, 9); assert.equal(t.ultras, 2); assert.equal(t.dplus, 4100);
});

import { sameEvent, editionsOf, progression, achievements } from '../src/index.ts';

test('histórico: mesma prova em outros anos, evolução e conquistas', () => {
  const r = (id: string, name: string, date: string, km: number, timeSec: number, extra: Partial<RaceResult> = {}): RaceResult => ({ id, name, date, mode: 'road', km, dplus: 0, timeSec, ...extra });
  const poa1 = r('a', '38º Maratona Internacional de Porto Alegre', '2023-06-04', 42.2, 12556, { city: 'Porto Alegre' });
  const poa2 = r('b', 'Maratona de Porto Alegre 2025', '2025-06-01', 42.2, 12400, { city: 'Porto Alegre' });
  const sp = r('c', 'SP City Marathon 2026', '2026-07-26', 42.2, 12655, { city: 'São Paulo' });
  const spm = r('d', 'Maratona Internacional de São Paulo - Treino', '2025-04-06', 42.2, 12508, { city: 'São Paulo' });
  const ams = r('e', 'Amsterdam Marathon - RP', '2024-10-20', 42.2, 12506, { city: 'Amsterdam', country: 'Holanda' });
  const poaHalf = r('f', 'Meia de Porto Alegre', '2024-01-01', 21.1, 6000);
  const all = [poa1, poa2, sp, spm, ams, poaHalf];
  assert.ok(sameEvent(poa1, poa2));
  assert.ok(!sameEvent(sp, spm), 'SP City ≠ Maratona de SP');
  assert.ok(!sameEvent(poa1, poaHalf), 'categoria diferente');
  assert.deepEqual(editionsOf(poa2, all).map(x => x.id), ['a']);
  const pg = progression(all, '42k');
  assert.deepEqual(pg.map(p => p.pr), [true, true, false, true, false]);
  const ach = Object.fromEntries(achievements(all).map(a => [a.id, a]));
  assert.ok(ach.marathon.done && ach.half.done && ach.sub4.done && ach.sub330.done && ach.abroad.done);
  assert.ok(!ach.ultra.done); assert.equal(ach.marathon5.progress!.cur, 5); assert.ok(ach.marathon5.done);
});
