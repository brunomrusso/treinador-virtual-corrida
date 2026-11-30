import { router } from 'expo-router';
import { View } from 'react-native';
import { Display, IconBtn, Row, Screen, T } from '../../src/components/ui';
import { LEGAL } from '../../src/legal';

const S = ({ title, children }: { title: string; children: string }) => (
  <View style={{ gap: 6 }}><Display size={17}>{title}</Display><T muted size={14}>{children}</T></View>
);

export default function Privacy() {
  const L = LEGAL;
  return (
    <Screen>
      <Row><IconBtn icon="back" label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></Row>
      <View style={{ gap: 4 }}>
        <Display size={28}>Política de privacidade</Display>
        <T muted size={13}>Atualizada em {L.updatedAt}</T>
      </View>
      <S title="Quem cuida dos seus dados">{`O ${L.appName} é mantido por ${L.controller}, responsável (controlador) pelos seus dados pessoais nos termos da Lei Geral de Proteção de Dados (Lei 13.709/2018). Contato para qualquer assunto sobre seus dados: ${L.contactEmail}.`}</S>
      <S title="Quais dados coletamos">{'• Conta: nome e e-mail.\n• Treino: tempo de corrida, volume semanal, provas e tempos, objetivos, dias disponíveis, treinos feitos, km, tempo e observações.\n• Dados de saúde (dados sensíveis): lesões e dias de pausa, frequência cardíaca (máxima, de repouso, de limiar, média dos treinos), resultados de exame ergoespirométrico e esforço percebido.\n• Se você conectar o Strava: data, tipo, distância, tempo, subida e frequência cardíaca média das suas atividades de corrida.'}</S>
      <S title="Para que usamos">{'Somente para montar, ajustar e mostrar o seu plano de treino a você. Não vendemos, não alugamos e não compartilhamos seus dados com anunciantes. Seus dados não são mostrados a outros usuários e não são usados para treinar modelos de inteligência artificial.'}</S>
      <S title="Base legal">{'Dados de conta e de treino: execução do contrato (prestação do serviço que você pediu). Dados de saúde: seu consentimento específico e destacado (art. 11, I, da LGPD), dado no cadastro. Você pode retirá-lo a qualquer momento excluindo a conta.'}</S>
      <S title="Com quem os dados ficam">{'Usamos fornecedores para operar o app, que tratam os dados em nosso nome: Supabase (banco de dados e login) e Render (hospedagem do site). Se você conectar o Strava, trocamos dados com o Strava conforme a sua autorização. Alguns desses serviços podem armazenar dados fora do Brasil, com as garantias previstas na LGPD.'}</S>
      <S title="Segurança">{'Cada conta só acessa os próprios dados (regras de acesso no banco). As senhas são guardadas de forma criptografada pelo serviço de login. As chaves de acesso ao Strava ficam só no servidor, nunca no app.'}</S>
      <S title="Por quanto tempo guardamos">{'Enquanto sua conta existir. Ao excluir a conta, apagamos seus dados do banco na hora; cópias de segurança são eliminadas no ciclo normal de backups do fornecedor.'}</S>
      <S title="Seus direitos">{`Você pode, a qualquer momento: confirmar se tratamos seus dados, acessá-los, corrigi-los, pedir a portabilidade, revogar o consentimento e pedir a eliminação. A exclusão completa está no app, em Perfil → Privacidade → Excluir minha conta. Para os demais pedidos, escreva para ${L.contactEmail}. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).`}</S>
      <S title="Mudanças nesta política">{'Se mudarmos esta política de forma relevante, avisaremos no app e pediremos seu aceite de novo.'}</S>
    </Screen>
  );
}
