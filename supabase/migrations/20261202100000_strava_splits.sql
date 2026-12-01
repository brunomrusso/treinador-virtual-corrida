-- Parciais por km e voltas do relógio de cada corrida do Strava (para o gráfico no treino feito).
-- Formato compacto: [{ "km": 1.0, "sec": 312, "elev": 4, "hr": 151 }, ...]. Preenchidas pelo webhook ou sob demanda.
alter table public.strava_activities add column if not exists splits jsonb;
alter table public.strava_activities add column if not exists laps jsonb;
