import { useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { Band, Btn, Card, Chips, Field, H, P, Screen } from '../../src/components/ui';

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() } } });
        if (error) throw error;
        if (!data.session) Alert.alert('Confirme seu e-mail', 'Enviamos um link de confirmação. Depois de confirmar, entre com seu e-mail e senha.');
      }
    } catch (e: any) {
      Alert.alert('Não foi possível entrar', translate(e?.message));
    } finally { setBusy(false); }
  }

  const invalid = !email.includes('@') || password.length < 6 || (mode === 'up' && !name.trim());
  return (
    <Screen header={<Band title="Treinador de corrida" sub="Sua planilha de corrida, que se adapta a você." />}>
      <Card>
        <Chips options={[['in', 'Entrar'], ['up', 'Criar conta']]} value={mode} onChange={setMode} />
        {mode === 'up' ? <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" /> : null}
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'in' ? 'password' : 'new-password'} hint={mode === 'up' ? 'Mínimo de 6 caracteres.' : undefined} />
        <Btn label={mode === 'in' ? 'Entrar' : 'Criar conta'} kind="primary" onPress={submit} disabled={invalid || busy} style={{ marginTop: 20 }} />
      </Card>
      <P muted small style={{ textAlign: 'center', marginTop: 20 }}>Seus treinos ficam salvos na sua conta e aparecem em qualquer aparelho.</P>
    </Screen>
  );
}

function translate(msg?: string) {
  if (!msg) return 'Tente de novo.';
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(msg)) return 'Esse e-mail já tem conta. Use "Entrar".';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos.';
  return msg;
}
