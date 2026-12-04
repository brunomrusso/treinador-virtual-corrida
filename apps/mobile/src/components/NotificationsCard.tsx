import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { disablePush, enablePush, isSubscribed, loadPrefs, pushSupport, savePrefs, sendTestPush, type NotifPrefs } from '../lib/push';
import { notify } from '../lib/notify';
import { c } from '../theme';
import { TimeWheel } from './TimeWheel';
import { Btn, Card, Label, T, Toggle } from './ui';

const fmtTime = (h: number, m: number) => `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;

/** Perfil → Notificações: ativar neste aparelho, horário do lembrete e o que receber. */
export function NotificationsCard() {
  const support = pushSupport();
  const [on, setOn] = useState<boolean | null>(null);
  const [prefs, setPrefs] = useState<NotifPrefs | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([isSubscribed().catch(() => false), loadPrefs().catch(() => null)]).then(([s, p]) => { if (alive) { setOn(s); setPrefs(p); } });
    return () => { alive = false; };
  }, []);

  if (support === 'unsupported') return null;

  const change = async (p: Partial<NotifPrefs>) => {
    const next = { ...(prefs ?? { daily: true, weekly: true, strava: true, hour: 7, minute: 0, tz: 'America/Sao_Paulo' }), ...p };
    setPrefs(next);
    try { await savePrefs(p); } catch (e: any) { notify('Notificações', e?.message ?? 'Não foi possível salvar'); }
  };
  const toggle = async () => {
    setBusy(true);
    try {
      if (on) { await disablePush(); setOn(false); }
      else { await enablePush(); setOn(true); setPrefs(await loadPrefs()); }
    } catch (e: any) { notify('Notificações', e?.message ?? 'Não foi possível ativar'); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <T weight="semi">Notificações</T>
      {support === 'ios-install' ? (
        <T muted size={13}>No iPhone, as notificações funcionam com o Runquivo instalado: no Safari, toque em Compartilhar → Adicionar à Tela de Início e abra o app pelo ícone.</T>
      ) : (
        <>
          <T muted size={13}>{on ? 'Ativadas neste aparelho.' : 'Receba o lembrete do treino do dia, o resumo da semana e o aviso das corridas do Strava.'}</T>
          <Btn label={busy ? 'Aguarde…' : on ? 'Desativar neste aparelho' : 'Ativar notificações'} kind={on ? 'secondary' : 'primary'} disabled={busy || on === null} onPress={toggle} style={{ minHeight: 44 }} />
          {on && prefs ? (
            <View style={{ gap: 12 }}>
              <ToggleRow label="Lembrete no dia de treino" hint="Só em dia de treino, se ainda não estiver feito." value={prefs.daily} onChange={v => change({ daily: v })} />
              {prefs.daily ? (
                <View>
                  <Label>Horário do lembrete · {fmtTime(prefs.hour, prefs.minute)}</Label>
                  <TimeWheel hour={prefs.hour} minute={prefs.minute} onChange={(hour, minute) => change({ hour, minute })} />
                </View>
              ) : null}
              <ToggleRow label="Resumo da semana" hint="Domingo, às 19h: treinos e km da semana que começa." value={prefs.weekly} onChange={v => change({ weekly: v })} />
              <ToggleRow label="Corrida recebida do Strava" hint="Assim que a corrida chega: qual treino ela cumpre, distância e ritmo." value={prefs.strava} onChange={v => change({ strava: v })} />
              <Btn label="Enviar notificação de teste" kind="ghost" onPress={async () => {
                try { const r = await sendTestPush(); if (!r.sent) notify('Notificações', 'Nenhum aparelho recebeu. Desative e ative de novo.'); }
                catch (e: any) { notify('Notificações', e?.message ?? 'Falhou'); }
              }} />
            </View>
          ) : null}
        </>
      )}
      <T size={11} color={c.faint}>O horário segue o fuso deste aparelho.</T>
    </Card>
  );
}

/** Texto à esquerda e a chave à direita, na mesma linha. */
function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={14} weight="medium">{label}</T>
        {hint ? <T muted size={12}>{hint}</T> : null}
      </View>
      <Toggle label={label} value={value} onChange={onChange} />
    </View>
  );
}
