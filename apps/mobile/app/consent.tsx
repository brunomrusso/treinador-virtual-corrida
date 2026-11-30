import { useState } from 'react';
import { View } from 'react-native';
import { ConsentFields } from '../src/components/ConsentFields';
import { Btn, Display, Screen, T } from '../src/components/ui';
import { notify } from '../src/lib/notify';
import { useAuth } from '../src/state/AuthContext';

/** Para contas criadas antes dos termos (ou quando os termos mudam): aceitar para continuar. */
export default function Consent() {
  const { acceptConsent, signOut } = useAuth();
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Screen footer={<View style={{ gap: 6 }}>
      <Btn label={busy ? 'Salvando…' : 'Aceitar e continuar'} disabled={!terms || !health || busy}
        onPress={async () => { setBusy(true); try { await acceptConsent(); } catch (e: any) { notify('Não foi possível salvar', e?.message ?? ''); } finally { setBusy(false); } }} />
      <Btn label="Sair da conta" kind="ghost" onPress={signOut} />
    </View>}>
      <View style={{ gap: 6 }}>
        <Display size={28}>Antes de continuar</Display>
        <T muted>Atualizamos nossos termos e precisamos do seu consentimento para tratar dados de saúde, como manda a LGPD.</T>
      </View>
      <ConsentFields terms={terms} health={health} onTerms={setTerms} onHealth={setHealth} />
      <T muted size={12}>Você pode retirar o consentimento a qualquer momento excluindo sua conta em Perfil → Privacidade.</T>
    </Screen>
  );
}
