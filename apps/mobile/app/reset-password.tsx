import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { notify } from '../src/lib/notify';
import { supabase } from '../src/lib/supabase';
import { Btn, Display, Field, Screen, T } from '../src/components/ui';
import { c } from '../src/theme';

/**
 * Nova senha: aberta pelo link do e-mail "Esqueci minha senha".
 * O link traz o acesso temporário no endereço (#access_token… ou ?code=…); aqui ele vira a sessão.
 */
export default function ResetPassword() {
  const [ready, setReady] = useState<'wait' | 'ok' | 'bad'>('wait');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === 'web') {
          const hash = new URLSearchParams(window.location.hash.slice(1));
          const code = new URLSearchParams(window.location.search).get('code');
          if (hash.get('access_token') && hash.get('refresh_token')) {
            const { error } = await supabase.auth.setSession({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')! });
            if (error) throw error;
          } else if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) throw error;
          }
          window.history.replaceState(null, '', '/reset-password'); // tira o acesso do endereço
        }
        const { data } = await supabase.auth.getSession();
        setReady(data.session ? 'ok' : 'bad');
      } catch { setReady('bad'); }
    })();
  }, []);

  async function save() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      notify('Senha alterada', 'Pronto! Use a nova senha nas próximas vezes.');
      router.replace('/');
    } catch (e: any) {
      notify('Não foi possível trocar a senha', /different from the old/i.test(e?.message ?? '') ? 'A nova senha precisa ser diferente da antiga.' : e?.message ?? 'Tente de novo.');
    } finally { setBusy(false); }
  }

  const invalid = pw.length < 8 || pw !== pw2;
  return (
    <Screen footer={ready === 'ok' ? <Btn label={busy ? 'Aguarde…' : 'Salvar nova senha'} onPress={save} disabled={invalid || busy} /> : <Btn label="Voltar para o login" kind="secondary" onPress={() => router.replace('/login?mode=in')} />}>
      <View style={{ gap: 6 }}>
        <Display size={30}>Nova senha</Display>
        <T muted>{ready === 'wait' ? 'Verificando o link…' : ready === 'bad' ? 'Este link expirou ou já foi usado. Peça outro em "Esqueci minha senha".' : 'Escolha uma senha nova para sua conta.'}</T>
      </View>
      {ready === 'ok' ? (
        <View style={{ gap: 16 }}>
          <Field label="Nova senha" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" placeholder="Mínimo de 8 caracteres" />
          <Field label="Repita a senha" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" placeholder="A mesma senha" />
          {pw2 && pw !== pw2 ? <T size={12} color={c.hard}>As senhas não são iguais.</T> : null}
        </View>
      ) : null}
    </Screen>
  );
}
