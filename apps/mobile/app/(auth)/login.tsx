import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { c } from '../../src/theme';
import { notify } from '../../src/lib/notify';
import { ConsentFields } from '../../src/components/ConsentFields';
import { LEGAL } from '../../src/legal';
import { supabase } from '../../src/lib/supabase';
import { Btn, Display, Field, IconBtn, Segmented, Screen, T } from '../../src/components/ui';

export default function Login() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'in' | 'up'>(params.mode === 'in' ? 'in' : 'up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim(), terms_version: LEGAL.version, health_consent: true } } });
        if (error) throw error;
        if (!data.session) notify('Confirme seu e-mail', 'Enviamos um link de confirmação. Depois de confirmar, entre com seu e-mail e senha.');
      }
    } catch (e: any) {
      notify('Não foi possível entrar', translate(e?.message));
    } finally { setBusy(false); }
  }

  async function forgot() {
    const e = email.trim();
    if (!e.includes('@')) { notify('Esqueci minha senha', 'Digite seu e-mail no campo acima e toque de novo em "Esqueci minha senha".'); return; }
    setBusy(true);
    try {
      const redirectTo = Platform.OS === 'web' ? `${window.location.origin}/reset-password` : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(e, { redirectTo });
      if (error) throw error;
      notify('Verifique seu e-mail', `Se ${e} tiver conta, enviamos um link para criar uma senha nova. Confira também o spam.`);
    } catch (err: any) {
      notify('Não foi possível enviar', /rate limit|seconds/i.test(err?.message ?? '') ? 'Aguarde um minuto e tente de novo.' : translate(err?.message));
    } finally { setBusy(false); }
  }

  const invalid = !email.includes('@') || password.length < (mode === 'up' ? 8 : 6) || (mode === 'up' && (!name.trim() || !terms || !health));
  return (
    <Screen footer={<Btn label={busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : 'Criar conta'} onPress={submit} disabled={invalid || busy} />}>
      <View style={{ flexDirection: 'row' }}>
        <IconBtn icon="back" label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />
      </View>
      <View style={{ gap: 6 }}>
        <Display size={30}>{mode === 'in' ? 'Bem-vindo de volta' : 'Crie sua conta'}</Display>
        <T muted>{mode === 'in' ? 'Seu plano está esperando por você.' : 'Leva 2 minutos. Depois montamos seu plano.'}</T>
      </View>
      <Segmented options={[['up', 'Criar conta'], ['in', 'Entrar']]} value={mode} onChange={setMode} />
      <View style={{ gap: 16 }}>
        {mode === 'up' ? <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" placeholder="Como quer ser chamado" /> : null}
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="voce@email.com" />
        <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'in' ? 'password' : 'new-password'} placeholder={mode === 'up' ? 'Mínimo de 8 caracteres' : 'Sua senha'} />
        {mode === 'in' ? (
          <Pressable onPress={forgot} disabled={busy} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'flex-end' }}>
            <T size={13} color={c.accent} weight="semi">Esqueci minha senha</T>
          </Pressable>
        ) : null}
      </View>
      {mode === 'up' ? <ConsentFields terms={terms} health={health} onTerms={setTerms} onHealth={setHealth} /> : null}
      <T muted size={12} style={{ textAlign: 'center' }}>Seus treinos ficam salvos na sua conta e aparecem em qualquer aparelho.</T>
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
