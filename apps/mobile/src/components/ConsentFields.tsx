import { router } from 'expo-router';
import { View } from 'react-native';
import { Checkbox, T, TextLink } from './ui';

/** Os dois aceites exigidos (LGPD): termos + política, e consentimento específico para dados de saúde. */
export function ConsentFields({ terms, health, onTerms, onHealth }: { terms: boolean; health: boolean; onTerms: (v: boolean) => void; onHealth: (v: boolean) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Checkbox value={terms} onChange={onTerms}>
        <T size={14}>Li e aceito os <TextLink onPress={() => router.push('/legal/terms')}>Termos de uso</TextLink> e a <TextLink onPress={() => router.push('/legal/privacy')}>Política de privacidade</TextLink>.</T>
      </Checkbox>
      <Checkbox value={health} onChange={onHealth}>
        <T size={14}>Autorizo o uso dos meus dados de saúde (lesões, frequência cardíaca, exames e esforço) apenas para montar e ajustar meu plano de treino.</T>
      </Checkbox>
    </View>
  );
}
