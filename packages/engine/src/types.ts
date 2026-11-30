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
/** Data local no formato YYYY-MM-DD */
export type ISODate = string;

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
  raceName?: string;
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
}
