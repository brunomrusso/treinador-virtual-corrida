import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Display, Field, IconBtn, Notice, Row, Screen, T } from '../src/components/ui';
import { deleteAccount } from '../src/lib/account';
import { notify } from '../src/lib/notify';
import { c } from '../src/theme';

const WORD = 'EXCLUIR';

/** Exclusão definitiva da conta (LGPD). Pede para digitar a palavra para evitar engano. */
export default function DeleteAccount() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <Screen footer={<Btn label={busy ? 'Excluindo…' : 'Excluir minha conta para sempre'} disabled={typed.trim().toUpperCase() !== WORD || busy}
      style={{ backgroundColor: c.danger }}
      onPress={async () => { setBusy(true); try { await deleteAccount(); router.replace('/welcome'); } catch (e: any) { notify('Não foi possível excluir', e?.message ?? ''); } finally { setBusy(false); } }} />}>
      <Row><IconBtn icon="back" label="Voltar" onPress={back} /></Row>
      <View style={{ gap: 6 }}>
        <Display size={28}>Excluir conta</Display>
        <T muted>Isso apaga de forma definitiva:</T>
      </View>
      <T>• Sua conta e login{'\n'}• Seu plano, todos os treinos registrados e o histórico{'\n'}• Lesões, zonas de FC, testes e provas{'\n'}• A conexão com o Strava (o acesso é revogado)</T>
      <Notice tone="injury">Não dá para desfazer. Suas atividades continuam no Strava, mas saem deste app.</Notice>
      <Field label={`Para confirmar, digite ${WORD}`} value={typed} onChangeText={setTyped} autoCapitalize="characters" placeholder={WORD} />
    </Screen>
  );
}
