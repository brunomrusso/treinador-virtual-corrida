import { router } from 'expo-router';
import { View } from 'react-native';
import { Display, IconBtn, Row, Screen, T } from '../../src/components/ui';
import { LEGAL } from '../../src/legal';

const S = ({ title, children }: { title: string; children: string }) => (
  <View style={{ gap: 6 }}><Display size={17}>{title}</Display><T muted size={14}>{children}</T></View>
);

export default function Terms() {
  const L = LEGAL;
  return (
    <Screen>
      <Row><IconBtn icon="back" label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></Row>
      <View style={{ gap: 4 }}>
        <Display size={28}>Termos de uso</Display>
        <T muted size={13}>Atualizados em {L.updatedAt}</T>
      </View>
      <S title="O serviço">{`O ${L.appName} gera planos de treino de corrida a partir das informações que você fornece e os ajusta conforme você registra seus treinos. O plano é calculado por regras de treinamento; ele não é prescrito individualmente por um profissional.`}</S>
      <S title="Saúde em primeiro lugar">{'O app não substitui avaliação médica nem orientação de profissional de educação física. Antes de começar ou aumentar seus treinos, faça uma avaliação médica, principalmente se tiver doença, lesão, dor ou se estiver voltando de uma pausa. Pare imediatamente e procure atendimento se sentir dor no peito, falta de ar fora do normal, tontura ou dor que piora.'}</S>
      <S title="Sua responsabilidade">{'Você é responsável pelas informações que fornece e por decidir se e como faz cada treino, de acordo com seu corpo, o clima e o terreno. As sugestões de ritmo, frequência cardíaca e volume são referências, não obrigações.'}</S>
      <S title="Sua conta">{'Mantenha sua senha em segredo. Você pode excluir sua conta a qualquer momento em Perfil → Privacidade. Podemos suspender contas usadas de forma abusiva ou ilegal.'}</S>
      <S title="Serviços de terceiros">{'A conexão com o Strava é opcional e segue também os termos do Strava. Strava é marca de seus respectivos donos; o app não é afiliado ao Strava.'}</S>
      <S title="Limitação de responsabilidade">{'Dentro do permitido pela lei, não nos responsabilizamos por lesões ou danos decorrentes da prática esportiva, nem por indisponibilidades temporárias do serviço.'}</S>
      <S title="Mudanças e contato">{`Podemos atualizar estes termos; mudanças relevantes serão avisadas no app e exigirão novo aceite. Dúvidas: ${L.contactEmail}. Estes termos seguem a legislação brasileira.`}</S>
    </Screen>
  );
}
