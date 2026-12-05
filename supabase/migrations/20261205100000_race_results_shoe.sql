-- Histórico de provas: tênis usado (opcional)
alter table public.race_results add column if not exists shoe text;
