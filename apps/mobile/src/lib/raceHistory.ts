import { useEffect, useState } from 'react';
import type { RaceResult } from '@tvc/engine';
import { supabase } from './supabase';

/** Histórico de provas (tabela race_results). Fica na conta, fora do plano. */
const fromRow = (r: any): RaceResult => ({
  id: r.id, date: r.date, name: r.name, city: r.city, country: r.country, mode: r.mode, km: Number(r.km), dplus: r.dplus ?? 0,
  timeSec: r.time_sec, position: r.position, note: r.note, shoe: r.shoe ?? null, stravaId: r.strava_id ? Number(r.strava_id) : null,
});

export async function loadResults(): Promise<RaceResult[]> {
  const { data, error } = await supabase.from('race_results').select('*').order('date');
  if (error) {
    // Tabela ainda não criada (migração pendente): o app segue sem histórico
    if (/race_results|does not exist|schema cache/i.test(error.message)) return [];
    throw error;
  }
  return (data ?? []).map(fromRow);
}

export async function saveResult(r: Omit<RaceResult, 'id'> & { id?: string }): Promise<RaceResult> {
  const row = {
    ...(r.id ? { id: r.id } : {}), date: r.date, name: r.name, city: r.city || null, country: r.country || null, mode: r.mode, km: r.km, dplus: r.dplus || 0,
    time_sec: r.timeSec || null, position: r.position || null, note: r.note || null, shoe: r.shoe || null, strava_id: r.stravaId || null, updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase.from('race_results').upsert(row).select().single();
  if (error) throw new Error(/'shoe'/i.test(error.message) ? 'Falta ativar o campo de tênis no banco (migração race_results_shoe).' : /race_results|schema cache/i.test(error.message) ? 'O histórico de provas ainda não foi ativado no banco (migração race_results).' : error.message);
  return fromRow(data);
}

export async function deleteResult(id: string): Promise<void> {
  const { error } = await supabase.from('race_results').delete().eq('id', id);
  if (error) throw error;
}

// Cache simples compartilhado entre telas (aba Provas, tela da prova), recarregado ao salvar/apagar
let cache: RaceResult[] | null = null;
let loading: Promise<RaceResult[]> | null = null;
const listeners = new Set<(r: RaceResult[]) => void>();
const publish = (r: RaceResult[]) => { cache = r; listeners.forEach(l => l(r)); };

export function refreshResults(): Promise<RaceResult[]> {
  loading = loadResults().then(r => { publish(r); return r; }).finally(() => { loading = null; });
  return loading;
}

/** Histórico de provas da conta. `error` quando não deu para carregar. */
export function useRaceResults() {
  const [list, setList] = useState<RaceResult[] | null>(cache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listeners.add(setList);
    if (!cache && !loading) refreshResults().catch(e => setError(e?.message ?? 'Erro ao carregar o histórico'));
    return () => { listeners.delete(setList); };
  }, []);
  return { results: list ?? [], loaded: list != null, error };
}

/** Ao sair da conta, o histórico de quem estava logado não fica na memória */
export const clearResultsCache = () => { cache = null; };
