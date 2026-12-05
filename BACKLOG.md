# Backlog

Prioridade de cima para baixo. Atualizado em 01/12/2026.

## P1 — Antes de convidar os primeiros usuários

### Privacidade e LGPD (obrigatório)
- [x] Consentimento explícito para dados de saúde (lesões, FC, exame) no cadastro
- [x] Política de privacidade e termos de uso (links no cadastro e no Perfil)
- [ ] Preencher responsável e e-mail de contato em `apps/mobile/src/legal.ts` e revisar os textos com um advogado
- [x] Excluir conta e todos os dados pelo app (LGPD; exigido pela App Store)
- [x] Webhook de desautorização do Strava: apagar tokens quando o atleta revoga pelo Strava

### Segurança
- [ ] Supabase: religar confirmação de e-mail; Site URL = endereço do Render
- [ ] Supabase: proteção contra senhas vazadas e limite de tentativas de login
- [x] Edge Function `strava`: restringir CORS ao domínio do app
- [ ] Captcha (Turnstile/hCaptcha) no login e cadastro — ligar no Supabase só junto com o app, senão bloqueia o login
- [ ] **Próximo (05/12):** Entrar com Google — você: cliente OAuth no Google Cloud (retorno `https://ychwvjypchihidqyshbg.supabase.co/auth/v1/callback`) + provider Google no Supabase; app: botão "Continuar com Google" no login/cadastro e nome puxado da conta. Testar no iPhone instalado

### Robustez técnica
- [x] GitHub Actions: rodar testes do motor + checagem de tipos (motor e app) a cada push
- [x] Conflito entre dois aparelhos: `save_plan_state` com versão base; app recarrega no conflito
- [ ] Monitoramento de erros (Sentry) no app

## P2 — Escala e custo
- [x] Strava por webhooks: corridas guardadas no banco em tempo real; app só consulta o Strava se a última consulta tiver mais de 6 h
- [x] Mapa do percurso (trajeto do Strava) no treino feito
- [x] Parciais por km e voltas do relógio no treino feito (Strava)
- [x] Mapa com fundo (Mapbox, imagem estática sob demanda: escuro na rua, Outdoors no trail)
- [x] Salvar só semanas/treinos alterados (`save_plan_delta`; cai no salvamento completo se a migration não estiver aplicada)
- [ ] Rotina diária no servidor (Edge Function + cron): avaliar semana, sincronizar Strava, disparar notificações
- [ ] Strava: pedir aprovação para mais de 10 atletas (análise sem prazo garantido)

## P3 — Funcionalidades que vendem e retêm
- [ ] Mostrar resumo do plano antes de pedir cadastro (conversão) + período grátis e assinatura (paywall)
- [x] App instalável pela web (PWA: Android e iPhone, sem loja), com cache para abrir sem internet
- [x] Notificações (Web Push): lembrete no dia de treino no horário escolhido e resumo da semana no domingo; agendador pg_cron
- [ ] Lojas: EAS Build (APK Android; TestFlight/iOS exige conta Apple)
- [ ] Conectar Strava também no app nativo (hoje só pelo site)
- [x] Aba Evolução: volume feito × planejado, sequência de semanas cumpridas, evolução do limiar nos testes
- [x] Provas: calendário do ano, histórico de provas (busca no Strava pela data), recordes pessoais, cidade/país
- [x] Revisão das telas (04/12): esqueci minha senha, Perfil/Zonas em branco, vírgula decimal, treino de hoje feito com resultado, confirmar desfazer, mudar dia só para frente
- [x] Notificação quando uma corrida chega do Strava (qual treino cumpre, km, ritmo, FC), com opção no Perfil
- [x] Nível de condicionamento: ritmos descontados pela pausa (até registrar teste/prova), estimativa pelas corridas do Strava (ritmo × FC) e origem do limiar visível na Evolução e nas Zonas
- [x] Objetivos sem prova: manter o condicionamento (plano contínuo), evoluir numa distância (tomada de tempo), começar a correr (corrida/caminhada até 5 km); cancelar a prova-alvo no meio do ciclo
- [x] Outros esportes do Strava (musculação, pedal, natação...) aparecem na semana, só para registro
- [ ] Outros esportes pesarem na carga da semana (cansaço) — por enquanto não entram no plano
- [ ] Força e mobilidade: 2 sessões curtas/semana (prevenção de lesão; descida e tornozelo no trail)
- [ ] Estratégia de prova: ritmo por trecho (rua); nutrição por hora e por posto (ultra)
- [x] "Por que este treino?" em cada sessão
- [ ] Ajuste por calor: avisar para correr por FC/esforço em dia quente
- [ ] Garmin: exportar treino em .FIT (cópia via USB) agora; Training API quando a Garmin reabrir inscrições

## P4 — Visual e uso
- [ ] Tema claro (seguir o celular + Automático/Claro/Escuro no Perfil): logo "fundo claro" do kit, verde mais escuro para textos, mapa claro
- [ ] Remarcar treino arrastando na faixa da semana; deslizar entre semanas na aba Hoje
- [ ] Telas de carregamento com o formato do conteúdo; estados vazios melhores
- [x] Nome e identidade: **Runquivo** (logo RQ, #B4FF00 / #090B0D / #FFFFFF; ícone e favicon)
- [ ] Conferir marca no INPI, domínio e @ no Instagram; tela de abertura (splash) no app instalável
- [x] Botão oficial "Connect with Strava" e logo "Powered by Strava" (guia de marca)
- [ ] Descrição correta do app no painel do Strava
- [ ] Funcionar sem internet: guardar a semana no aparelho (o app já abre offline; faltam os dados do plano)

## Negócio
- [ ] Modo assessoria: treinador acompanha vários alunos, ajusta treinos, vê quem não treinou (papel `coach` já previsto no banco)
- [ ] Revisar as regras do motor com um treinador de corrida antes do lançamento

## Feito (30/11/2026)
Motor de treino com testes · Supabase multiusuário com RLS · app Expo (web no Render) · visual premium escuro ·
trail com trilha/esteira/rua · retomada após pausa · Strava (importar corridas) · feedback do treino ·
zonas de ritmo/FC/esforço + testes de avaliação · calendário de provas (A/B/C) · seletor de data

## Feito (01/12/2026)
Aba Evolução · "Por que este treino?" · gravação incremental · mapa Mapbox · parciais e voltas ·
identidade Runquivo · cabeçalhos padronizados · app instalável (PWA)
