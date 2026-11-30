import type { ISODate } from './types.ts';

const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: ISODate): Date => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s: ISODate, n: number): ISODate => { const d = parseDate(s); d.setDate(d.getDate() + n); return toISO(d); };
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
/** 0 = segunda ... 6 = domingo */
export const weekday = (s: ISODate): number => (parseDate(s).getDay() + 6) % 7;
export const mondayOf = (s: ISODate): ISODate => addDays(s, -weekday(s));
export const weekEnd = (start: ISODate): ISODate => addDays(start, 6);

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const fmtShort = (s: ISODate) => { const d = parseDate(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const DAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const DAY_LONG = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
