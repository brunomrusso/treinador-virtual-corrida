// Identidade Runquivo: preto #090B0D + verde elétrico #B4FF00 + branco, números em Space Grotesk, texto em Inter.
export const c = {
  bg: '#090B0D',
  surface: '#14181D',
  surface2: '#0F1216',
  raised: '#161A20',
  line: '#262B33',
  lineSoft: '#1C2027',
  ink: '#F2F4F7',
  muted: '#A3ACB9',
  faint: '#6B7480',
  accent: '#B4FF00',
  accentInk: '#090B0D',
  accentSoft: '#1F2A0B',
  easy: '#5EEAD4',
  hard: '#FB7185',
  mid: '#FBBF24',
  long: '#A78BFA',
  danger: '#FB7185',
  warnBg: '#2A2410',
  warn: '#FBBF24',
};

export const f = {
  display: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
};

/** Cor de cada tipo de treino (barras, etiquetas, gráficos) */
export const typeColor = { easy: c.easy, quality: c.hard, long: c.long, race: c.accent } as const;
export const typeLabel = { easy: 'Leve', quality: 'Qualidade', long: 'Longão', race: 'Prova' } as const;

/** Número com 1 casa no máximo e vírgula decimal (4,5 · 38,5 · 10) */
export const n1 = (v: number | string) => String(Math.round(Number(v) * 10) / 10).replace('.', ',');
