import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { dismissInstall, installDismissed, promptInstall, useInstallState } from '../lib/pwa';
import { c } from '../theme';
import { Icon } from './Icon';
import { Btn, Card, T } from './ui';

/** Cartão "Instalar o app" (Perfil). Some quando o app já está instalado ou o navegador não permite. */
export function InstallAppCard() {
  const state = useInstallState();
  if (state === 'installed' || state === 'unsupported') return null;
  return (
    <Card>
      <T weight="semi">Instalar o Runquivo</T>
      <Body state={state} />
    </Card>
  );
}

/** Aviso discreto na aba Hoje, uma vez; pode ser dispensado. */
export function InstallAppBanner() {
  const state = useInstallState();
  const [hidden, setHidden] = useState(installDismissed);
  if (hidden || state === 'installed' || state === 'unsupported') return null;
  return (
    <Card style={{ paddingVertical: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T weight="semi" size={14} style={{ flex: 1 }}>Tenha o Runquivo na tela inicial</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Dispensar" hitSlop={10} onPress={() => { dismissInstall(); setHidden(true); }}>
          <Icon name="close" size={18} color={c.muted} />
        </Pressable>
      </View>
      <Body state={state} compact />
    </Card>
  );
}

function Body({ state, compact }: { state: 'prompt' | 'ios'; compact?: boolean }) {
  if (state === 'prompt') return (
    <>
      {!compact ? <T muted size={13}>Abre em tela cheia, com ícone próprio, como um app — sem precisar de loja.</T> : null}
      <Btn label="Instalar o app" kind={compact ? 'secondary' : 'primary'} onPress={() => { promptInstall(); }} style={{ minHeight: 44 }} />
    </>
  );
  return (
    <T muted size={13}>
      No Safari, toque em <T size={13} weight="semi">Compartilhar</T> (o quadrado com a seta para cima) e depois em{' '}
      <T size={13} weight="semi">Adicionar à Tela de Início</T>.{compact ? '' : ' O Runquivo passa a abrir em tela cheia, com ícone próprio.'}
    </T>
  );
}
