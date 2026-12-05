export type Level = 'ini' | 'int' | 'adv';
export type Mode = 'road' | 'trail';
export type Release = 'weekly' | 'monthly';
export type SessionType = 'easy' | 'quality' | 'long' | 'race';
export type SessionStatus = 'pending' | 'done' | 'skipped';
export type Severity = 'leve' | 'moderada' | 'grave';
/** Onde o treino de trail é feito naquele dia */
export type Terrain = 'trail' | 'treadmill' | 'road';
/** Como o atleta sentiu o treino */
export type Feeling = 'easy' | 'ok' | 'hard';
/** Por onde o atleta prefere se guiar nos treinos */
export type Guide = 'pace' | 'hr' | 'rpe';
/** De onde vêm as zonas de FC: exame ergoespirométrico, teste de campo de 30 min ou estimativa por FC máx/repouso */
export type HrSource = 'lab' | 'field' | 'estimate';
export type TestKind = '3k' | '5k' | '30min' | 'race';

/** Prova no meio do ciclo. B = importante (mini-polimento e recuperação); C = treino (sem polimento). */
export interface Race { id: string; name: string; date: ISODate; mode: Mode; km: number; dplus?: number; priority: 'B' | 'C'; goalTime?: string; city?: string; country?: string }

export interface ZoneSettings {
  guide: Guide;
  hrSource?: HrSource;
  /** Exame: FC e velocidade (km/h) do 1º e do 2º limiar ventilatório */
  vt1Hr?: number; vt2Hr?: number; vt1Kmh?: number; vt2Kmh?: number;
  /** Teste de 30 min: FC média dos últimos 20 min (≈ FC de limiar) */
  lthr?: number;
  /** Estimativa (e teto da Z5 nos outros métodos) */
  maxHr?: number; restHr?: number;
}

export interface TestResult { date: ISODate; sessionId?: string; kind: TestKind; km: number; minutes: number; avgHr?: number | null; vdot: number; applied: boolean }
/** Data local no formato YYYY-MM-DD */
export type ISODate = string;

/**
 * Objetivo do plano:
 * - race: prova-alvo com data (o ciclo termina nela)
 * - maintain: manter o condicionamento (plano contínuo, sem data de fim; estende sozinho)
 * - improve: evoluir numa distância (ciclo que termina numa tomada de tempo)
 * - start: começar a correr (corrida/caminhada até correr 5 km; termina num desafio)
 */
export type Goal = 'race' | 'maintain' | 'improve' | 'start';

export interface AthleteProfile {
  level: Level;
  years?: number;
  /** Volume semanal atual (média das últimas 4 semanas), km */
  weeklyKm?: number;
  /** Maior corrida do último mês, km */
  longestKm?: number;
  /** Prova ou teste recente: distância (km) e tempo (mm:ss ou h:mm:ss) */
  recentDist?: number;
  recentTime?: string;
  recentInjury?: boolean;
  /** Volume semanal habitual antes de uma pausa (km). Para quem tem histórico e está voltando. */
  pastWeeklyKm?: number;
  /** Maior distância que já completou (treino ou prova), km */
  longestEverKm?: number;
  /** Há quantos meses está parado ou com volume bem abaixo do habitual */
  monthsOff?: number;
  mode: Mode;
  /** Rua: 5 | 10 | 21.1 | 42.2 */
  goalDist?: number;
  /** Trail: distância e ganho de altimetria */
  trailKm?: number;
  trailDplus?: number;
  /** Objetivo (ausente = prova-alvo) */
  goal?: Goal;
  /** De onde veio a marca usada nos ritmos (recentTime/recentDist) e quando: depois disso, a pausa não desconta mais */
  fitnessSource?: 'test' | 'race' | 'strava';
  fitnessDate?: ISODate;
  /** A pausa já foi descontada dos ritmos e avisada (planos criados antes do desconto) */
  detrainNoted?: boolean;
  /** Conserto único de treinos mudados de dia que sumiram (ver restoreLostMoved) */
  movesRepaired?: boolean;
  /** Manutenção: volume semanal a manter (km) */
  maintainKm?: number;
  raceName?: string;
  /** Onde é a prova-alvo (opcional) */
  raceCity?: string;
  raceCountry?: string;
  /** Data da prova-alvo; nos outros objetivos, a data da tomada de tempo ou o fim do horizonte atual (manutenção) */
  raceDate: ISODate;
  goalTime?: string;
  daysPerWeek: number;
  /** 0 = segunda ... 6 = domingo */
  availDays: number[];
  longDay: number;
  release: Release;
  /** Trail: dias (0=seg..6=dom) em que o atleta consegue ir à trilha. Ausente = todos. */
  trailDays?: number[];
  /** Trail: tem esteira disponível? Define a alternativa padrão nos dias sem trilha. */
  treadmill?: boolean;
  /** Zonas de treino e preferência de guia (ritmo, FC ou esforço) */
  zones?: ZoneSettings;
}

export interface SessionVariant { title: string; km: number; dplus: number; steps: string[] }

export interface Session {
  id: string;
  date: ISODate;
  type: SessionType;
  hard: boolean;
  title: string;
  km: number;
  dplus: number;
  steps: string[];
  status: SessionStatus;
  realKm?: number | null;
  rpe?: number | null;
  moved?: boolean;
  /** Feedback do que foi feito (preenchido pelo atleta ou importado do Strava) */
  realMin?: number | null;
  realDplus?: number | null;
  feeling?: Feeling | null;
  note?: string | null;
  source?: 'manual' | 'strava' | null;
  realAvgHr?: number | null;
  /** Onde o treino foi feito de verdade (detectado pelo Strava ou escolhido pelo atleta); não muda o plano */
  realTerrain?: Terrain | null;
  /** Palpite a confirmar (ex.: corrida comum com muito desnível → talvez trilha) */
  terrainGuess?: Terrain | null;
  /** Treino que é um teste de avaliação (3 km, 5 km ou 30 min) */
  test?: TestKind | null;
  /** Prova do calendário (B/C) que este treino representa */
  raceId?: string | null;
  activityIds?: number[] | null;
  /** Só em planos de trail: terreno escolhido e as versões do treino para cada terreno */
  terrain?: Terrain;
  variants?: Partial<Record<Terrain, SessionVariant>>;
}

export interface Week {
  /** Índice global da semana no ciclo (0 = semana do início do plano) */
  i: number;
  start: ISODate;
  phase: 0 | 1 | 2 | 3;
  target: number;
  recovery: boolean;
  paused: boolean;
  dplus: number;
  planned: number;
  sessions: Session[];
}

export interface Injury {
  severity: Severity;
  days: number;
  area?: string;
  start: ISODate;
  returnDate: ISODate;
}

export interface PlanEvent { date: ISODate; kind: 'created' | 'adapted' | 'injury' | 'info'; text: string }

export interface PlanState {
  profile: AthleteProfile;
  planStart: ISODate;
  /** Incrementa a cada regeneração; usado para ids estáveis e únicos */
  revision: number;
  weeks: Week[];
  log: PlanEvent[];
  /** Semanas (start) já avaliadas pela readaptação automática */
  evaluated: ISODate[];
  injury: Injury | null;
  warnings: string[];
  /** Histórico de testes de avaliação */
  tests?: TestResult[];
  /** Provas B/C no ciclo (a prova alvo fica no perfil) */
  races?: Race[];
}
