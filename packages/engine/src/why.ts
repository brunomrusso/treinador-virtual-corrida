import type { PlanState, Session } from './types.ts';
import { athleteModel, PHASES } from './model.ts';
import { diffDays } from './dates.ts';
import { recoveryDays } from './races.ts';

const PHASE_WHY = [
  'Fase de base: construir volume aeróbico com segurança, para o corpo aguentar os treinos mais duros que vêm depois.',
  'Fase de construção: o volume continua subindo e entram estímulos de limiar e força.',
  'Fase específica: os treinos ficam parecidos com a prova — ritmo, terreno e duração.',
  'Polimento: o volume cai para você chegar descansado, mantendo um pouco de intensidade para não "desligar".',
];

/** Por que o treino de qualidade existe, a partir do nome (rua e trail). */
function qualityWhy(title: string, trail: boolean): string {
  const t = title.toLowerCase();
  if (/teste/.test(t)) return '';
  if (/power hiking/.test(t)) return 'Power hiking: em ultra, caminhar forte nas subidas é mais rápido e econômico que correr. Este treino ensina a técnica e fortalece glúteos e panturrilhas.';
  if (/descida/.test(t)) return 'Subidas longas + descidas: as descidas são o que mais destrói as pernas em trail. Treiná-las agora protege o quadríceps no dia da prova.';
  if (/subida|ladeira/.test(t)) return 'Subidas: força específica de corrida com menos impacto que tiros no plano. Melhora a passada e a economia — em trail, é o treino que mais transfere para a prova.';
  if (/fartlek/.test(t)) return 'Fartlek: variações de ritmo sem rigidez de distância. Acostuma o corpo a mudar de marcha e prepara para treinos mais estruturados.';
  if (/limiar|tempo run/.test(t)) return 'Limiar: correr perto do ritmo que você sustenta por ~1 hora eleva o ponto em que o cansaço acelera. É o treino que mais melhora provas de 10 km para cima.';
  if (/intervalado|tiros/.test(t)) return 'Intervalado: tiros curtos e fortes aumentam o VO2máx (a "potência do motor"). As pausas permitem acumular mais tempo em alta intensidade do que num esforço contínuo.';
  if (/ritmo de|blocos|contínuo em m|afiação/.test(t)) return 'Ritmo de prova: ensina o corpo (e a cabeça) a sustentar exatamente o ritmo-alvo, ajustando respiração, passada e gasto de energia.';
  if (/progressivo/.test(t)) return 'Progressivo: começa leve e termina forte — treina terminar bem cansado, como no final da prova.';
  if (/aceleraç|ativação/.test(t)) return 'Ativação: estímulos curtos para manter as pernas "acordadas" sem gerar cansaço.';
  return trail ? 'Treino de qualidade: estímulo específico para o terreno da sua prova.' : 'Treino de qualidade: o estímulo forte da semana.';
}

/**
 * Explicação em linguagem simples de por que este treino está no plano, nesta semana.
 * Usa só o que o plano já sabe (fase, tipo, semana de recuperação, provas, terreno).
 */
export function whySession(st: PlanState, id: string): string[] {
  const week = st.weeks.find(w => w.sessions.some(s => s.id === id));
  const s = week?.sessions.find(x => x.id === id);
  if (!week || !s) return [];
  const m = athleteModel(st.profile);
  const out: string[] = [];
  const race = s.raceId ? st.races?.find(r => r.id === s.raceId) : undefined;

  if (s.type === 'race' && race) {
    out.push(race.priority === 'B'
      ? `Prova B: importante, mas não é o objetivo. O plano fez um mini-polimento antes e deixa ${recoveryDays(race)} dias de recuperação depois.`
      : 'Prova C: vale como treino forte e experiência de prova. Sem polimento — corra controlado e use para testar estratégia.');
    if (s.test === 'race') out.push('Registre seu tempo: uma prova é o melhor teste para recalibrar seus ritmos.');
    return out;
  }
  if (s.type === 'race' && (st.profile.goal === 'improve' || st.profile.goal === 'start'))
    return [st.profile.goal === 'start'
      ? 'O desafio que fecha o ciclo: correr a distância inteira. Não importa o tempo — importa chegar. A marca de hoje calibra o seu próximo plano.'
      : 'A tomada de tempo que fecha o ciclo: mostra quanto você evoluiu desde o início e recalibra seus ritmos para o próximo plano. Semana mais leve antes, para você chegar descansado.'];
  if (s.type === 'race') return ['É o dia. Tudo no ciclo foi pensado para você chegar aqui descansado e preparado. Nada de novo hoje.'];

  if (s.test) {
    out.push('Teste de avaliação: mede onde você está agora para recalibrar os ritmos (e a FC de limiar, no de 30 min). Os treinos ficam na medida certa — nem fáceis demais, nem pesados.');
    out.push(week.recovery ? 'Ele cai numa semana de recuperação de propósito: descansado, o resultado reflete sua forma real.' : 'Ele abre o plano para os ritmos partirem do seu nível real.');
  } else if (s.type === 'easy') {
    out.push('Rodagem leve: soma volume aeróbico (capilares, mitocôndrias, resistência dos tendões) sem roubar energia dos treinos-chave. Devagar de verdade é o certo — se não dá para conversar, está rápido.');
  } else if (s.type === 'long') {
    out.push(m.trail && m.raceKm > 30
      ? 'Longão: em ultra, o que mais conta é o "tempo de pé" — acostumar pernas, estômago e cabeça a horas de esforço. Treine aqui a alimentação e o equipamento da prova.'
      : 'Longão: o treino mais importante da semana para resistência. Ensina o corpo a poupar glicogênio e a usar mais gordura como combustível.');
    if (s.steps.some(x => /ritmo de prova/.test(x))) out.push('O final em ritmo de prova simula correr cansado no ritmo-alvo — exatamente o que acontece na segunda metade da prova.');
  } else {
    const q = qualityWhy(s.title, m.trail);
    if (q) out.push(q);
  }

  if (s.terrain && s.terrain !== 'trail' && s.variants?.trail) {
    out.push(s.terrain === 'treadmill'
      ? 'Sem trilha hoje: na esteira a inclinação substitui a subida e mantém o mesmo estímulo.'
      : 'Sem trilha hoje: na rua, ladeiras e escadarias fazem o papel das subidas.');
  }

  if (week.recovery) out.push('Semana de recuperação: volume cerca de 25% menor para o corpo assimilar as últimas semanas. É aqui que você fica mais forte.');
  else if (!week.paused) out.push(st.profile.goal === 'maintain'
    ? 'Plano de manutenção: o volume fica estável e os treinos se alternam em blocos de 4 semanas (3 de carga e 1 mais leve), com um teste a cada ~8 semanas para recalibrar os ritmos.'
    : PHASE_WHY[week.phase]);

  const prev = st.weeks.find(w => w.i === week.i - 1);
  if (prev && prev.target > 0 && week.target > prev.target && !week.recovery && week.phase < 3) {
    out.push(`Volume da semana: ${week.target} km (+${Math.round(((week.target - prev.target) / prev.target) * 100)}% sobre a anterior) — subida gradual para evitar lesão.`);
  }
  const weeksToRace = Math.ceil(diffDays(s.date, st.profile.raceDate) / 7);
  const target = st.profile.goal === 'improve' ? 'a tomada de tempo' : st.profile.goal === 'start' ? 'o desafio final' : 'a prova-alvo';
  if (weeksToRace > 0 && st.profile.goal !== 'maintain') out.push(`Faltam ${weeksToRace} semana${weeksToRace > 1 ? 's' : ''} para ${target} (fase: ${PHASES[week.phase].toLowerCase()}).`);
  return out;
}
