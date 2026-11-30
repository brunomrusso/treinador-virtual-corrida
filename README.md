# Treinador Virtual de Corrida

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
   `supabase/migrations/` (`20261130000000_init.sql`, depois `20261130120000_trail_terrain.sql`). (Ou, com a CLI: `npx supabase link` e `npx supabase db push`.)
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

## Como os dados ficam no banco

| Tabela | Conteúdo |
| --- | --- |
| `profiles` | Conta (nome, papel: atleta/treinador/admin) — criada automaticamente no cadastro |
| `plans` | Um ciclo até uma prova: perfil do atleta, prova, lesão ativa, revisão. Só 1 ativo por usuário |
| `plan_weeks` | Semanas: fase, volume-alvo, D+, recuperação/pausa |
| `sessions` | Treinos: data, tipo, km, D+, passos, status, km real, esforço |
| `plan_events` | Log de ajustes do treinador ("semana recalibrada", "lesão registrada"…) |
| `injuries` | Histórico de lesões |

Todas têm `user_id` e políticas RLS `user_id = auth.uid()`. O app roda o motor e grava o estado inteiro numa
transação pela função `save_plan_state`, que também confere se o plano pertence a quem está chamando.

## Próximos passos sugeridos

- Job diário (Supabase Edge Function + cron) para avaliar semanas e mandar notificações push.
- Integração com Strava / Garmin / Apple Health para marcar treinos automaticamente.
- Assinatura (RevenueCat) e papel de treinador humano acompanhando vários atletas.
- Revisão das regras do motor por um treinador de corrida antes do lançamento.

> O app não substitui orientação médica. As regras de lesão são conservadoras e sempre orientam procurar um profissional.
