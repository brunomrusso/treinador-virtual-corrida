import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { checkStravaState } from '../src/lib/strava';
import { Btn, Display, T } from '../src/components/ui';
import { usePlan } from '../src/state/PlanContext';
import { c } from '../src/theme';

/** Volta da autorização do Strava: troca o código pela conexão e importa as corridas. */
export default function StravaCallback() {
  const { code, scope, error, state } = useLocalSearchParams<{ code?: string; scope?: string; error?: string; state?: string }>();
  const { plan, finishStravaConnect } = usePlan();
  const [msg, setMsg] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !plan) return;
    started.current = true;
    if (error) { setMsg('Você não autorizou o acesso ao Strava. Dá para tentar de novo no Perfil.'); return; }
    if (!code || !checkStravaState(state)) { setMsg('Não foi possível confirmar a conexão. Tente de novo pelo Perfil.'); return; }
    finishStravaConnect(code, scope).then(() => router.replace('/profile')).catch(e => setMsg(e?.message ?? 'Erro ao conectar.'));
  }, [plan, code, scope, error, state, finishStravaConnect]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
      {msg ? <>
        <Display size={22} style={{ textAlign: 'center' }}>Strava não conectado</Display>
        <T muted style={{ textAlign: 'center' }}>{msg}</T>
        <Btn label="Voltar ao Perfil" onPress={() => router.replace('/profile')} />
      </> : <>
        <ActivityIndicator color={c.accent} size="large" />
        <T muted>Conectando ao Strava e buscando suas corridas…</T>
      </>}
    </View>
  );
}
