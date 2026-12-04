# Runquivo — treinamento inteligente de corrida

App de planilhas de corrida que se adaptam ao atleta: rua e trail, todas as distâncias, iniciante a avançado.

- Plano até a prova-alvo, com fases (base → construção → específico → polimento) e ritmos pelo VDOT.
- Trail com altimetria: metas de D+ por semana e "km-esforço" (100 m D+ ≈ 1 km).
- Trail flexível: cada treino tem versão **trilha, esteira e rua**. O atleta informa os dias em que tem trilha e se tem esteira; no dia, troca com um toque (a esteira converte D+ em inclinação; a rua usa ladeiras, escadas e um longão um pouco maior).
- O atleta escolhe quantos dias treina e em quais dias; pode mudar o treino de dia dentro da semana.
- Marca treino feito (km real e esforço) ou não feito.
- Readapta sozinho: semana com baixa aderência, treino-chave perdido, lesão no meio do ciclo, mudança de rotina ou de prova.
- Liberação semanal ou mensal da planilha.
- Multiusuário: login, e cada atleta só enxerga os próprios dados (Row Level Security no Postgres).

## Estrutura

```
packages/engine/   Motor de treino em TypeScript puro (sem dependências). Gera e readapta o plano.
  src/             generate.ts (gera semanas), plan.ts (readaptação, lesão, mudar dia, liberação),
                   model.ts (nível, picos, layout dos dias), workouts.ts (catálogo), pace.ts (VDOT)
  test/            Testes (node:test)
apps/mobile/       App Expo (iOS, Android e web) com expo-router + Supabase
supabase/          Migrations do banco (tabelas, RLS, função save_plan_state)
```

O motor roda no app e não depende de tela nem de banco: dá para reutilizar no servidor (jobs diários, painel do treinador).

## Rodando

Pré-requisitos: Node 22+, conta grátis no [Supabase](https://supabase.com), app **Expo Go** no celular.

1. **Instalar dependências** (na raiz):
   ```bash
   npm install
   cd apps/mobile && npx expo install --fix   # alinha as versões com o SDK atual do Expo
   ```
2. **Criar o banco**: no Supabase, crie um projeto. Em *SQL Editor*, cole e rode, **em ordem**, cada arquivo de
   `supabase/migrations/`, em ordem de nome (`20261130000000_init.sql`, `20261130120000_trail_terrain.sql`, `20261130180000_feedback_strava.sql`, `20261130200000_zones_tests.sql`, `20261130220000_races.sql`, `20261201000000_consent_conflict.sql`, `20261201100000_strava_activities.sql`, `20261202000000_save_plan_delta.sql`, `20261202100000_strava_splits.sql`, `20261202200000_strava_profile.sql`, `20261203000000_real_terrain.sql`, `20261203100000_push.sql`, `20261204000000_push_minutes.sql`). (Ou, com a CLI: `npx supabase link` e `npx supabase db push`.)
3. **Login por e-mail**: em *Authentication → Sign In / Providers → Email*, deixe ativo.
   Para testar mais rápido, desative "Confirm email"; reative antes de lançar.
4. **Variáveis**: copie `apps/mobile/.env.example` para `apps/mobile/.env` e preencha URL e *anon key*
   (*Project Settings → API*). A *anon key* é pública por design; a proteção dos dados vem do RLS.
5. **Abrir o app**:
   ```bash
   npm run mobile        # depois leia o QR code com o Expo Go, ou aperte "w" para abrir no navegador
   ```

Testes do motor: `npm test` · checagem de tipos do motor: `npm run typecheck`.

## Publicar na web (grátis, no Render)

O arquivo `render.yaml` já tem tudo configurado.

1. Em [render.com](https://render.com), entre com o GitHub e clique em **New → Blueprint**.
2. Escolha o repositório `treinador-virtual-corrida`.
3. Quando pedir `EXPO_PUBLIC_SUPABASE_ANON_KEY`, cole a chave *publishable* do Supabase e confirme.
4. Aguarde o build (alguns minutos). O app fica em `https://treinador-virtual-corrida.onrender.com` (ou parecido).
5. No Supabase, em **Authentication → URL Configuration**, coloque esse endereço como **Site URL**.

Depois disso, todo `git push` na `main` publica uma versão nova sozinho.

## Calendário de provas

- Aba **Provas**: prova alvo (A) editável — nome, rua/trail, distância, D+, data, meta — e provas B/C no ciclo.
- **B (importante)**: treinos fortes viram leves nos 2 dias antes, longão da semana encurta, dia seguinte livre e
  ~1 dia leve a cada 5 km-esforço depois.
- **C (de treino)**: entra no lugar do treino do dia; só a véspera fica leve.
- Resultado de prova de rua pode recalibrar ritmos (como um teste). Avisos para prova B perto da alvo.

## Zonas de treino e testes

- O atleta escolhe se guiar por **ritmo, FC ou esforço** (Perfil → Configurar zonas). Cada passo do treino mostra a zona (Z1–Z5) e o alvo.
- **FC**: por exame ergoespirométrico (FC e velocidade dos dois limiares), teste de 30 min (FC média dos últimos 20 min) ou estimativa (FC máx/repouso).
- **Ritmo**: VDOT a partir de um teste (3 km, 5 km, 30 min) ou prova; o exame, se tiver velocidades, define leve e limiar.
- Tiros curtos (até 3 min / 1.000 m) são sempre guiados por ritmo/esforço: a FC demora a responder.
- **Testes** são agendados nas semanas de recuperação (a cada 8 semanas; na 1ª, se não houver prova recente). O resultado mostra limiar antes × depois; resultado pior pede confirmação antes de mudar qualquer coisa.
- Com o Strava, a FC média de cada corrida é importada; treino leve acima da Z2 gera alerta.

## Conectar o Strava

As corridas do Strava marcam os treinos como feitos (km, tempo e subida reais). O segredo do app Strava e os
tokens dos atletas ficam só na Edge Function `supabase/functions/strava`, nunca no app.

1. **Banco**: rode `supabase/migrations/20261130180000_feedback_strava.sql` no SQL Editor.
2. **App no Strava**: em [strava.com/settings/api](https://www.strava.com/settings/api) crie um app.
   *Authorization Callback Domain* = o domínio do site (ex.: `treinador-virtual-corrida.onrender.com`, sem `https://`).
   Anote o **Client ID** e o **Client Secret**.
3. **Função**: no Supabase, *Edge Functions → Deploy a new function → Via Editor*, nome `strava`,
   cole `supabase/functions/strava/index.ts` e publique. (Ou, com a CLI: `npx supabase functions deploy strava`.)
4. **Segredos**: *Edge Functions → Secrets*: `STRAVA_CLIENT_ID` e `STRAVA_CLIENT_SECRET`.
5. No app: **Perfil → Conectar com o Strava**.

Limites do Strava: um app novo atende 1 atleta e pode subir para 10 sem análise; acima disso precisa de aprovação.
Antes de lançar, troque o botão pelo oficial "Connect with Strava" (guia de marca do Strava).

## Privacidade, LGPD e segurança

- Cadastro exige aceite dos Termos e da Política e consentimento específico para dados de saúde (gravados em `profiles`);
  contas antigas ou termos novos (`apps/mobile/src/legal.ts` → `version`) caem na tela de aceite.
- **Preencha** `controller` e `contactEmail` em `apps/mobile/src/legal.ts` e revise os textos com um advogado.
- Excluir conta: Edge Function `account` (apaga o usuário; tudo some em cascata; revoga o Strava).
- Webhook do Strava (`strava-webhook`, sem verificação de JWT): apaga tokens quando o atleta revoga pelo Strava.
- Segredo `APP_ORIGIN` nas funções `strava` e `account` restringe quem pode chamá-las.
- `save_plan_state` recebe a versão carregada (`p_base`) e recusa gravação se outro aparelho salvou antes.

## Como os dados ficam no banco

| Tabela | Conteúdo |
| --- | --- |
| `profiles` | Conta (nome, papel: atleta/treinador/admin) — criada automaticamente no cadastro |
| `plans` | Um ciclo até uma prova: perfil do atleta, prova, lesão ativa, revisão. Só 1 ativo por usuário |
| `plan_weeks` | Semanas: fase, volume-alvo, D+, recuperação/pausa |
| `sessions` | Treinos: data, tipo, km, D+, passos, status, km real, esforço |
| `plan_events` | Log de ajustes do treinador ("semana recalibrada", "lesão registrada"…) |
| `injuries` | Histórico de lesões |
| `strava_activities` | Corridas do Strava (com trajeto), gravadas pelo webhook/sincronização; o atleta só lê as próprias |
| `strava_connections` | Tokens do Strava por usuário — sem acesso pelo app (RLS sem políticas), só pela Edge Function |

Todas têm `user_id` e políticas RLS `user_id = auth.uid()`. O app roda o motor e grava o estado inteiro numa
transação pela função `save_plan_state`, que também confere se o plano pertence a quem está chamando.

## Próximos passos sugeridos

- Job diário (Supabase Edge Function + cron) para avaliar semanas e mandar notificações push.
- Integração com Strava / Garmin / Apple Health para marcar treinos automaticamente.
- Assinatura (RevenueCat) e papel de treinador humano acompanhando vários atletas.
- Revisão das regras do motor por um treinador de corrida antes do lançamento.

> O app não substitui orientação médica. As regras de lesão são conservadoras e sempre orientam procurar um profissional.

## Mapa com fundo (Mapbox, opcional)

No treino feito, o trajeto do Strava aparece desenhado. Com uma chave do Mapbox, o botão **Ver no mapa** mostra o
percurso sobre o mapa (estilo escuro na rua; estilo Outdoors, com relevo e trilhas, no trail). Usa a API de imagens
estáticas do Mapbox: 50 mil imagens/mês grátis (com cartão cadastrado; sem cartão, 5 mil), depois US$ 1 a cada mil.

1. Crie a conta em mapbox.com e, em **Tokens**, crie um token público (`pk.…`) com **URL restrictions**:
   `https://treinador-virtual-corrida.onrender.com` e `http://localhost:8081`.
2. Coloque em `apps/mobile/.env` → `EXPO_PUBLIC_MAPBOX_TOKEN=pk.…` e no Render (Environment) com o mesmo nome.
3. No Render, **Manual Deploy** para gerar o site com a chave. Sem a chave, nada muda.
