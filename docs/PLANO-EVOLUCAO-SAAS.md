# Plano de Evolução SaaS: do lançamento ao crescimento

Este plano continua o [PLANO-PUBLICACAO-SAAS.md](PLANO-PUBLICACAO-SAAS.md) e o [PLANO-TRANSFORMACAO-SAAS.md](PLANO-TRANSFORMACAO-SAAS.md). Aqueles documentos registram o que já foi construído. Este organiza o que vem depois, em fases com critério de pronto.

**Estado em 04/12/2026:**
- Prontos em código e publicados no Supabase: login com Clerk, sincronização em nuvem, paywall, checkout PIX e cartão, e-mails transacionais, telemetria com consentimento, pré-reserva do Pro, resumo semanal e exclusão de conta.
- Ainda bloqueado: a cobrança real, que depende da aprovação da AbacatePay.

**Como ler:** cada item traz o porquê, o que fazer, onde mexer e quando está pronto. A ordem das fases é a ordem recomendada. Dentro de cada fase, os itens são independentes, salvo onde uma dependência está indicada.

---

## Fase 0: Pendências de configuração (antes de tudo)

São ajustes nos painéis, sem código, que destravam recursos já publicados.

| # | Item | Onde | Pronto quando |
|---|------|------|---------------|
| 0.1 ✅ | Claim `email` no token de sessão do Clerk: `"email": "{{user.primary_email_address}}"` | Clerk → Sessions → Customize session token | Um login novo grava `profiles.email_verified = true` |
| 0.2 ✅ | Aplicar a migração `20261204000000_verified_profile_email.sql` e publicar `account-delete` e `subscription-lifecycle-cron` | `npx supabase db push --remote` e `npx supabase functions deploy ...` | `list_migrations` mostra a versão e as funções estão na versão nova |
| 0.3 ✅ | Caixas `privacidade@` e `suporte@extratoestudos.com.br` | Cloudflare Email Routing (o MX do domínio hoje é nulo) | Um e-mail de teste chega às duas caixas |
| 0.4 ✅ | Login com Google | Clerk → SSO connections, com credenciais próprias do Google Cloud. App do Google em **In production** | O botão aparece no modal e um login novo funciona em `extratoestudos.com.br/app` |
| 0.5 🔧 | AbacatePay em produção (checkout PIX gerando cobrança desde 05/12; falta a compra real e o estorno) | Após a aprovação: `ABACATEPAY_API_KEY` e `ABACATEPAY_WEBHOOK_SECRET` nos secrets do Supabase, mais o webhook cadastrado | Uma compra PIX real ativa o Pro e o estorno funciona (Smoke Test D-Zero) |
| 0.6 ✅ | Incluir o Google como provedor de login na Política de Privacidade (só se o 0.4 for feito) | [legal-documents.ts](../src/domain/legal/legal-documents.ts) | O texto cita o Google, e a versão legal sobe |

---

## Fase 1: Fundação para vender sem medo

O objetivo é que nenhum cliente pague e fique sem o Pro, e que nenhuma falha passe despercebida.

### 1.1 🔧 Teste de ponta a ponta do fluxo de dinheiro
- **Status:** script pronto em `scripts/smoke-money-flow.mjs` (API, sem navegador); falta o staging existir para rodar. Ver [OPERACAO-SAAS.md](OPERACAO-SAAS.md).
- **Por quê:** os testes atuais cobrem cada parte isolada. Foi assim que os erros entre login, token, checkout e sincronização passaram despercebidos.
- **O que fazer:**
  - Escrever um teste que percorra: login → `ensure_profile` → checkout no modo de testes da AbacatePay → webhook → perfil Pro → `state-sync` (push e pull) → renovação → estorno.
  - Rodar contra o ambiente de staging (1.2).
- **Onde:** `tests/e2e/saas-money-flow.spec.js` (Playwright, que já é usado no projeto), com dados semeados por script.
- **Pronto quando:** o teste roda antes de cada publicação e falha se qualquer elo quebrar.
- **Depende de:** 1.2.

### 1.2 🔧 Ambiente de staging
- **Status:** decidido usar um branch de preview do Supabase, criado na hora do teste e apagado depois (exige o plano Pro). Roteiro em [OPERACAO-SAAS.md](OPERACAO-SAAS.md). Não há site de staging: `STAGING_CONFIG` fica vazio. Falta a primeira execução.
- **Por quê:** hoje as migrações são ensaiadas direto no banco de produção, com rollback.
- **O que fazer:**
  - Criar um branch do Supabase, ou um segundo projeto, com as mesmas migrações.
  - Usar a instância de desenvolvimento do Clerk e o modo de testes da AbacatePay.
  - Publicar o site em um subdomínio, por exemplo `staging.extratoestudos.com.br`, com um `wrangler` de staging.
- **Onde:** `supabase/` (branch), um novo arquivo `wrangler.staging.jsonc` e a configuração pública por ambiente em [saas-public-config.ts](../src/config/saas-public-config.ts).
- **Pronto quando:** `npx supabase db push` roda primeiro em staging, e o teste 1.1 passa lá.

### 1.3 ✅ Monitoramento de erros e alertas
- **Status:** alertas por e-mail (Resend) em 5xx das funções e falhas de envio do cron; erros do navegador no PostHog (`client_error`). `OPS_ALERT_EMAIL` configurado (alerta real recebido em 05/12). Falta o alerta de tendência no PostHog.
- **Por quê:** hoje um erro no navegador ou numa Edge Function só aparece se alguém reclamar.
- **O que fazer:**
  - Capturar exceções no app, com o registro de erros do PostHog (já contratado) ou com o Sentry.
  - Registrar falhas das Edge Functions com o nome da função.
  - Criar alertas para:
    - Webhook de pagamento com erro.
    - Cron que não rodou ou rodou com falhas.
    - Picos de 401 ou 500 no `state-sync`.
- **Onde:** [application-bootstrap.ts](../src/bootstrap/application-bootstrap.ts) (handler global), `supabase/functions/_shared/` (um helper de log) e os painéis de alerta.
- **Pronto quando:** um erro provocado de propósito em staging gera um alerta em até 5 minutos.
- **Cuidado (LGPD):** os erros no navegador só podem ser enviados com o consentimento de telemetria, e sem dados de estudo.

### 1.4 🔧 Backup com restauração testada
- **Status:** roteiro em [OPERACAO-SAAS.md](OPERACAO-SAAS.md); PITR fica para quando houver clientes pagantes (plano Pro). Falta executar o ensaio uma vez.
- **O que fazer:**
  - Ativar o point-in-time recovery no Supabase.
  - Restaurar um backup em staging uma vez e conferir os dados.
  - Registrar o passo a passo.
- **Pronto quando:** existe um roteiro de restauração e ele já foi executado uma vez com sucesso.

### 1.5 ✅ Publicação automatizada (CI/CD)
- **Status:** `promote-production.yml` avança o branch `production` depois do CI (e do teste em staging), e o Cloudflare Workers Builds publica o `production`.
- **O que fazer:** um workflow que, a cada push na main, roda o typecheck, os testes unitários e o build, e publica em staging. A publicação em produção fica com aprovação manual.
- **Onde:** `.github/workflows/deploy.yml`.
- **Pronto quando:** nenhum deploy de produção acontece sem os testes passando.

### 1.6 ✅ Um só estado do Pro em todas as entradas
- **Status:** `PRO_SALES_OPEN` em [entitlements.ts](../src/domain/billing/entitlements.ts), ligado (vendas abertas desde 05/12). A landing e o paywall leem o mesmo interruptor; desligado, o paywall não cobra e mostra "Avise-me quando o Pro abrir".
- **Por quê:** a landing mostra o selo "Em preparação" ao lado do botão "Assinar plano Pro", e o modal (`/app?upgrade=pro`) promete liberação imediata no PIX. O visitante não sabe se pode comprar.
- **O que fazer:**
  - Um único sinalizador de disponibilidade do Pro, lido pela landing, pelo rodapé, pelo paywall e pelos bloqueios do app.
  - Cobrança fechada: "Começar grátis" é a ação principal, e a ação paga vira "Avise-me quando o Pro abrir" (lista de espera, com confirmação e sem sugerir cobrança).
  - Cobrança aberta (depois do 0.5): o selo some e todos os pontos mostram "Assinar".
- **Onde:** [landing.tsx](../src/landing.tsx) (selo "Em preparação"), [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx) e a configuração pública do SaaS.
- **Pronto quando:** com o sinalizador desligado, nenhuma tela sugere pagamento. Com ele ligado, nenhuma tela diz "em preparação".

### 1.7 ✅ Ciclo escolhido preservado e total em destaque
- **Status:** a landing manda `?ciclo=mensal|anual`; o paywall abre nesse ciclo e, se pedir login, guarda o ciclo na sessão e reabre nele depois de entrar, sem cobrar sozinho. O anual mostra primeiro "R$ 178,80 à vista por 12 meses", com a equivalência e a economia (R$ 60,00) abaixo.
- **Por quê:** escolher Mensal (R$ 19,90) na landing e clicar em assinar abre o app com o Anual selecionado (R$ 178,80). O cartão anual destaca "R$ 14,90/mês" mais que o valor à vista.
- **O que fazer:**
  - Levar o ciclo da landing ao app (por exemplo `?upgrade=pro&ciclo=mensal`) e mantê-lo ao abrir o modal e depois do login, sem iniciar o pagamento sozinho.
  - Mostrar primeiro "R$ 178,80 à vista por 12 meses", com a equivalência mensal e a economia abaixo.
  - Hoje o checkout fecha o paywall e abre a conta quando o perfil não tem e-mail. Depois do login, ele deve voltar ao paywall no mesmo ciclo.
- **Onde:** [SaaSAccountIsland.tsx](../src/ui/components/SaaSAccountIsland.tsx) (`handleCheckout`), [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx) e a landing.
- **Pronto quando:** quem escolheu Mensal nunca cai no Anual, nem depois de entrar na conta.

---

## Fase 2: Conversão

O objetivo é transformar visitantes e usuários Free em assinantes, medindo cada passo.

### 2.1 Funil no PostHog (primeiro, antes de mudar preço ou paywall)
- **Por quê:** os eventos já existem, mas ninguém olha o funil.
- **O que fazer:**
  - Montar no PostHog o funil `landing_cta_click → app_opened → paywall_opened → pro_checkout_started`, com `pro_waitlist_joined` como saída alternativa.
  - Medir a conversão por origem (`utm_source`).
  - Medir a conversão do teste grátis (`pro_trial_started`) para o pago.
- **Pronto quando:** existe um painel com a taxa de cada etapa, revisado toda semana.

### 2.2 ✅ Teste grátis do Pro por 7 dias, sem cartão
- **Status:** no ar (migração `20261205000000_pro_trial.sql` aplicada, cron e site publicados): botão no paywall, avisos D-2/D-0 e volta ao Free no cron. Falta medir a conversão do teste para o pago no funil (2.1).
- **Por quê:** o valor do Pro (sincronização e limites maiores) só aparece com o uso. Um teste grátis converte melhor que a pré-reserva.
- **O que fazer:**
  - Criar uma RPC `start_pro_trial()` que, uma vez por perfil, grava `plan_tier = 'pro'`, `subscription_status = 'trialing'` e `subscription_period_end = now() + 7 dias`.
  - Fazer `has_active_pro` aceitar `trialing`.
  - Avisar por e-mail em D-2 e D-0, pelo cron que já existe.
  - Ao fim do teste, os dados continuam no aparelho (garantia local-first).
- **Onde:**
  - Migração nova (coluna `trial_used_at` e a RPC).
  - [entitlements.ts](../src/domain/billing/entitlements.ts) (status `trialing`).
  - [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx) (botão "Testar 7 dias grátis").
  - `subscription-lifecycle-cron`.
- **Pronto quando:** um usuário novo ativa o teste, sincroniza, recebe os avisos e volta ao Free sozinho no D+7.
- **Cuidado:** um teste por conta. Como cada conta do Clerk é nova, o abuso por e-mails descartáveis é um risco aceito na primeira versão.

### 2.3 ✅ Paywall que mostra o resultado
- **Status:** no ar desde 05/12. No Free o simulador abre com o cenário padrão (+30 min, 30 dias, 80%) completo; os outros presets têm cadeado e +60/+90 min aparecem borrados, e tocar neles abre o paywall. O paywall da 9ª disciplina explica o que muda com o Pro. Falta medir no funil (2.1).
- **Por quê:** bloquear sem mostrar o ganho converte pouco.
- **O que fazer:**
  - No simulador "E se?", mostrar o primeiro cenário completo e borrar os demais.
  - Na 9ª disciplina, explicar o que muda com o Pro.
  - Usar o texto do contrato de microcopy.
- **Onde:** [paywall-triggers.ts](../src/application/billing/paywall-triggers.ts), `what-if-controller.ts`, `subjects-tab-controller.ts` e [MICROCOPY-CONTRACT.md](MICROCOPY-CONTRACT.md).
- **Pronto quando:** cada gatilho mostra uma prévia concreta, e o funil (2.1) mede a diferença.

### 2.4 🔧 Plano anual em destaque
- **Status:** o anual vem marcado quando não há ciclo escolhido (1.7), com o total à vista primeiro e o selo "Economize R$ 60,00" no lugar de "Mais escolhido". O cartão em 12x volta quando `CARD_PAYMENTS_ENABLED` for ligado. Falta medir a proporção anual/mensal, que depende do painel de receita (5.1).
- **O que fazer:** deixar o anual selecionado por padrão no paywall, mostrar a economia em reais e manter o cartão em 12x visível.
- **Onde:** [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx) e a landing.
- **Pronto quando:** a proporção entre anual e mensal aparece no painel de receita (5.1).
- **Cuidado:** o anual só é o padrão quando a pessoa ainda não escolheu um ciclo. A escolha dela sempre vence (1.7). O valor à vista vem antes da equivalência mensal.

### 2.5 ✅ Demo que cumpre a promessa do botão
- **Status:** landing e paywall dizem "Explorar demo com dados fictícios". A landing abre `/app?demo=1`, que mostra direto a apresentação da demo ("Carregar demonstração"); o parâmetro sai da URL para não reabrir.
- **Por quê:** "Conhecer demonstração" leva ao app normal, onde é preciso achar outra ação. "Testar na Demo (140d)" parece um período de teste, mas é uma apresentação com uns cinco meses de dados fictícios.
- **O que fazer:**
  - Usar "Explorar demo com dados fictícios" nas duas entradas e ir direto ao roteiro da demo.
  - Manter o selo "Modo demonstração" e a saída explícita, que já funcionam bem.
- **Onde:** a landing e a entrada da demo no app (`demo-mode`).
- **Pronto quando:** um clique na landing abre a demo já no roteiro, e nenhum texto sugere teste grátis.

### 2.6 ✅ Linguagem e hierarquia unificadas
- **Status:** Clerk em pt-BR (`@clerk/localizations`, num pedaço que só carrega com o login) e com a cor da marca. O paywall mostra três ganhos (dois aparelhos, edital maior, onde melhorar) com os limites de `PRO_TIER_LIMITS`; "ilimitado" saiu de todas as telas, dos e-mails e dos Termos, e o plano se chama "Gratuito" em todo lugar.
- **Por quê:**
  - O login e o cadastro do Clerk aparecem em inglês, com botão cinza e estilo diferente do app.
  - O modal promete "Disciplinas, editais e flashcards ilimitados", mas o Pro tem tetos de 100 disciplinas, 10 concursos e 5.000 flashcards ([entitlements.ts](../src/domain/billing/entitlements.ts)).
  - No modal, o selo de economia espreme "Plano Pro Anual" em três linhas, e benefícios técnicos competem com o preço.
- **O que fazer:**
  - Clerk em pt-BR (localização), com a marca aplicada também nos estados de erro.
  - Três benefícios concretos no primeiro nível: estudar em dois aparelhos, cobrir um edital maior e entender onde melhorar.
  - Os mesmos números e o mesmo nome ("Gratuito" ou "Free", escolher um) na landing, no paywall e no app.
- **Onde:** a configuração do Clerk no app, [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx), a landing e [MICROCOPY-CONTRACT.md](MICROCOPY-CONTRACT.md).
- **Pronto quando:** nenhuma tela diz "ilimitado", e o login sai em português.

### 2.7 ✅ "Minha assinatura" como gestão, e estados do PIX
- **Status:** "Minha assinatura" abre a conta de quem é Pro. Na volta da página da AbacatePay, um aviso mostra "Confirmando seu pagamento", "Pagamento confirmado. Pro ativado" ou, depois de 30 s sem confirmação, "Ainda não recebemos" com "Gerar novo PIX" (cobre o PIX vencido). "Copiar código PIX" vem antes do QR no celular e só diz "copiado" depois da cópia. O reembolso em 7 dias tem botão próprio na conta.
- **Por quê:** a ação "Minha assinatura" abre o paywall, o que oferece uma nova venda a quem já é Pro.
- **O que fazer:**
  - Para quem é Pro: resumo do plano atual, vencimento ou renovação, forma de pagamento e ações de suporte.
  - No PIX, quatro estados distintos: aguardando pagamento, expirado, confirmado e Pro ativado.
  - No celular, "Copiar código PIX" vem antes do QR e só mostra "Copiado" depois que a cópia deu certo.
- **Onde:** [SaaSAccountIsland.tsx](../src/ui/components/SaaSAccountIsland.tsx) (menu da conta), [AuthAccountModal.tsx](../src/ui/components/AuthAccountModal.tsx) e [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx) (tela do PIX).
- **Pronto quando:** quem já é Pro encontra a própria assinatura, não outra oferta, e um PIX vencido diz que venceu.

---

## Fase 3: Retenção

O objetivo é que quem assina continue estudando e continue pagando.

### 3.1 🟡 Onboarding em até 60 segundos
- **Status:** medida instrumentada. O app já deixa estudar sem cadastro; agora `study_session_completed` sai a cada sessão salva (minutos e questões), e a primeira leva `secondsSinceFirstOpen`, contado a partir da primeira abertura neste aparelho. O redesenho do primeiro acesso espera a mediana real.
- **O que fazer:** levar o visitante a escolher um edital oficial (ou entrar no Modo Demo) e concluir o primeiro bloco de estudo, ou ver o Índice de Prontidão, antes de pedir cadastro.
- **Onde:** os fluxos de primeiro acesso (`first-access-views`) e o catálogo de editais.
- **Pronto quando:** a mediana do tempo até a primeira sessão concluída fica abaixo de 60 segundos (medido com `study_session_completed`).

### 3.2 ✅ E-mails de reativação
- **Status:** o app manda `lastStudyOn` e `examDate` em `set_weekly_digest`; o cron diário avisa, só a quem ligou o resumo e confirmou o e-mail, após 7 dias sem estudo (`reactivation-7d-{perfil}-{último dia}`) e a 30 dias da prova (`exam-30d-{perfil}-{data}`), com link para Minha conta (`/app?conta=1`). Corrigido junto: o resumo semanal lia a chave errada do estado salvo e saía zerado.
- **O que fazer:**
  - Avisar quem passou 7 dias sem estudar, só para quem ativou o resumo semanal ou deu um consentimento equivalente.
  - Mandar um lembrete 30 dias antes da data da prova, se ela estiver cadastrada.
- **Onde:** `subscription-lifecycle-cron` (nova regra) e os totais que já chegam por `set_weekly_digest`. A data da prova precisaria entrar no resumo enviado pelo app.
- **Pronto quando:** os envios aparecem em `email_logs` com dedupe por período e com link para desligar.

### 3.3 ✅ Pesquisa de cancelamento
- **Status:** o pedido de reembolso pergunta o motivo em um clique (Preço, Não estou usando, Falta um recurso, Já fiz a prova, Outro motivo); o código vai para `refund_requests.reason_code`, para o e-mail da operação e para o evento `pro_cancel_reason`. O painel do admin mostra os motivos agrupados. Pausa e oferta do anual ficaram de fora: o PIX não renova sozinho e o cancelamento de renovação no cartão não está ligado.
- **O que fazer:** ao cancelar a renovação, perguntar o motivo em um clique (preço, não uso mais, falta recurso, passei na prova, outro) e oferecer, quando fizer sentido, uma pausa ou o plano anual.
- **Onde:** o fluxo de "Cancelar renovação" em [AuthAccountModal.tsx](../src/ui/components/AuthAccountModal.tsx), mais um evento `pro_cancel_reason`, que entra na lista de eventos aceitos de `sanitize_app_usage_event`.
- **Pronto quando:** os motivos aparecem agrupados no painel do admin.

---

## Fase 4: Crescimento orgânico

O objetivo é trazer visitantes qualificados sem depender de anúncios.

### 4.1 🔧 Páginas públicas de editais (`/editais/<concurso>`)
- **Por quê:** é a maior alavanca de busca orgânica, e o catálogo de editais já existe.
- **O que fazer:**
  - Gerar no build uma página estática por edital, com matérias, pesos, horas sugeridas, JSON-LD e o botão "Importar no Extrato", que abre o app já configurado.
  - Incluir as páginas no `sitemap.xml`.
- **Onde:** [build-prod.mjs](../scripts/build-prod.mjs) (geração), o catálogo de editais e `sitemap.xml`.
- **Pronto quando:** as páginas aparecem indexadas no Search Console e o clique em "Importar" é medido.
- **Status:** `/editais` e uma página por preset importável (BB Escriturário, Caixa TBN, Caixa TBN TI, TJSP Escrevente e Oficial de Justiça 2026, PC-SP Escrivão, Investigador, Delegado e Perito Criminal 2023, PRF 2021, PF 2025 (Agente Administrativo, Delegado, Escrivão, Agente, Papiloscopista e Perito nas áreas de Informática Forense e Contábil-Financeira), BB Agente de Tecnologia 2022, INSS Técnico 2022, Receita Federal 2022 (Auditor-Fiscal e Analista-Tributário) e TSE Unificado 2024 (Analista Judiciário da Área Judiciária e Técnico Judiciário da Área Administrativa)), geradas por `scripts/build-edital-pages.mjs` dentro do `build-prod` e listadas no `sitemap.xml`. "Importar" abre `/app?edital=<id>` com o edital pré-selecionado e manda `landing_cta_click` com `featureKey` `edital_import:<id>`. Esses editais oficiais também entram no catálogo da nuvem, grátis, pelas migrations `20261205040000_tjsp_2026_catalog.sql` (o Escrevente 2026 substitui o 2024), `20261205050000_policiais_catalog.sql` (PC-SP e PRF) `20261205060000_pf_administrativo_catalog.sql` e `20261205070000_editais_lote_2_catalog.sql` (que também tira os modelos antigos `pf-agente-2021` e `receita-federal-afrfb`); o blueprint de reserva sai do próprio preset, então nuvem e app não divergem. Em 05/12/2026 entrou o restante da lista, também grátis: Correios 2024 (IBFC, 13 cargos), Câmara dos Deputados (3), TRT-4 2026 (FCC, 23), Petrobras 2023.2 técnico (16 ênfases) e 2021 superior (24), Transpetro 2026 (Cesgranrio, 61), CNU 2024 (8 blocos) e 2025 (9 blocos, com INSS e IBGE nas descrições), os outros 19 cargos do TSE Unificado, as outras 11 áreas de Perito da PF e os 14 cargos de nível superior do PF Administrativo, pelas migrations `20261206010000` a `20261206040000` (depois da `20261206000000` de indicações). Cortes: especialidade sem disciplinas nomeadas no edital vira uma disciplina só; o CNU tem um preset por bloco, não por cargo; pesos por cargo ficam de fora. Os lotes ficam em `scripts/editais/lotes/`, e `register` recusa tag que seja prefixo de outra. Agora são 226 presets e 15.649 tópicos. O catálogo agora é carregado sob demanda: o `exam-catalog.bundle.js` virou um índice leve (~10 KB gzip) e cada edital sai em `/catalog/<id>.json` (`scripts/build-catalog-presets.mjs`), baixado só ao importar; o service worker não o pré-carrega mais. A montagem dos presets deixou de clonar a disciplina inteira por preset (de ~23 s para ~2,4 s no navegador) e o importador ganhou busca por concurso. Os demais editais da nuvem ficam fora das páginas, porque a importação deles ainda não está ligada. Falta enviar o sitemap no Search Console e conferir a indexação.

### 4.2 🔧 Programa de indicação
- **Status:** código no ar (migração `20261206000000_referrals_and_lifecycle.sql` aplicada em 06/12, `abacatepay-checkout` publicado com o código). Cada perfil ganha um `referral_code` em `ensure_profile`; o link `/app?ref=CODIGO` fica guardado no aparelho até o checkout, que grava `billing_orders.referred_by_code`; ao pagar, `settle_billing_order` registra a indicação (uma por indicado, sem autoindicação) e soma 30 dias aos dois. Minha conta mostra o link, as conversões e os dias ganhos; o cartão da semana leva o link. O estorno do pedido indicado (pelo webhook ou pelo admin) marca a indicação como `revoked` e tira os 30 dias dos dois, por um gatilho em `billing_orders` (`20261206050000_referral_refund_revoke.sql`); o cenário está em `supabase/tests/paywall_rls.sql`. Falta confirmar com uma compra real indicada (depende do 0.5).
- **O que fazer:** cada assinante ganha um link com código. Quando um indicado assina, os dois ganham um mês de Pro. O cartão compartilhável da semana leva o link.
- **Onde:** migração nova (tabela de indicações e uma extensão de período em `settle_billing_order`), o checkout (código) e [WeeklyShareCardModal.tsx](../src/ui/components/WeeklyShareCardModal.tsx).
- **Pronto quando:** uma assinatura indicada estende o período dos dois automaticamente.
- **Depende de:** 0.5 (cobrança real).

### 4.3 Afiliados e mentores (antes do módulo B2B)
- **O que fazer:** links com `utm_source` e código de afiliado medidos no PostHog, mais um relatório mensal por afiliado.
- **Pronto quando:** existe um relatório de conversões por afiliado. Com tração comprovada, segue para o módulo B2B (Fase 6 do plano de transformação).

### 4.4 ✅ Micro-ferramentas gratuitas
- **Status:** `/ferramentas` e 7 páginas geradas por `scripts/build-tool-pages.mjs`: horas até a prova, ciclo de estudos, nota líquida Cebraspe, peso do edital, meta de questões, diagnóstico do plano e modelo de caderno de erros, com chamada para salvar no Extrato.
- **O que fazer:** páginas leves e indexáveis, como a "Calculadora de horas líquidas até a prova" e o "Gerador de ciclo de estudos", com chamada para salvar o plano no Extrato.

---

## Fase 5: Operação e confiança

### 5.1 🟡 Painel de receita no admin
- **Status:** o painel mostra MRR estimado (pelo plano do último pedido pago; teste grátis fora), recebido neste mês e no anterior (bruto e líquido, mês de Brasília), assinaturas novas e estornos em 30 dias, anual/mensal, carência e testes em andamento. "Retenção Ativa D7" virou "Sincronizaram nos últimos 7 dias". Corrigido junto: o `admin-api` devolve linhas em snake_case e o painel lia camelCase, então com dados reais os números saíam zerados; a normalização fica em `admin-service`. Falta conferir com o extrato da AbacatePay de um mês fechado.
- **O que fazer:** mostrar MRR, assinaturas novas, cancelamentos, proporção entre anual e mensal, inadimplentes no período de tolerância e testes grátis em andamento, ao lado das métricas de uso que já existem.
- **Onde:** `admin-api` (uma nova rota que lê `billing_orders` e `profiles`, só para admin) e o portal `/analytics.html`.
- **Pronto quando:** os números batem com o extrato da AbacatePay de um mês fechado.
- **Também:**
  - Separar a receita estimada da receita recebida, por período.
  - Renomear "Retenção Ativa D7" para "Sincronizaram nos últimos 7 dias", que é o que a métrica mede ([AdminDashboardView.tsx](../src/ui/views/AdminDashboardView.tsx)).

### 5.2 ✅ Exportação de dados em autoatendimento (LGPD art. 18)
- **Status:** "Baixar meus dados" em Minha conta junta o estado local ao que a função `account-export` devolve: perfil, estado e snapshots da nuvem, cobranças e renovações, pedidos de reembolso, e-mails enviados, eventos de uso, pré-reserva e ações da equipe sobre a conta (sem quem agiu nem o IP).
- **O que fazer:** um botão "Baixar meus dados" em "Minha conta", que junta o estado local, o perfil e o histórico de cobranças da nuvem num JSON.
- **Onde:** uma nova Edge Function `account-export` (autenticada como a `account-delete`) e o botão no modal.
- **Pronto quando:** o arquivo inclui tudo o que o banco guarda sobre o titular.

### 5.3 ✅ Página de status e central de ajuda
- **Status:** `/ajuda` (estática) responde PIX, reembolso, sincronização, exclusão e login com Google em navegadores de apps, e mostra o status do app e da nuvem verificado na hora. Links no rodapé da landing e do app, no paywall e em Minha conta. Se o monitor de uptime tiver uma página pública, vale linkar também.
- **O que fazer:**
  - Uma página de status (o monitor de uptime já existe).
  - Uma central de ajuda curta: PIX, estorno em 7 dias, sincronização entre aparelhos, exclusão de conta e login com Google em navegadores de apps.
- **Pronto quando:** a central tem link no rodapé, no paywall e na tela de conta.

### 5.4 ✅ Onde ficam os estudos, em palavras claras
- **Status:** a tela de dados abre com "Onde ficam seus estudos": Neste navegador, Nuvem do Extrato Pro e Servidor próprio (avançado). No conflito de contas, o backup vem primeiro e em destaque, e cada opção diz o que será substituído. O rodapé da landing tem Ajuda, Status, Suporte, Privacidade, Termos e Preferências de métricas (que reabre o aviso). Os links legais que apontavam para `/?legal=` (a landing não trata o parâmetro) foram para `/app?legal=`.
- **Por quê:** "Gerenciar dados e backups" mostra exportação, recuperação e "Sincronização WebDAV (E2EE)", enquanto o Pro promete "sincronização automática na nuvem". Não fica claro onde os dados moram.
- **O que fazer:**
  - Três opções com nomes claros: Neste navegador, Nuvem do Extrato Pro e Servidor próprio (avançado).
  - No conflito de contas ([AccountMergeConflictModal.tsx](../src/ui/components/AccountMergeConflictModal.tsx)), destacar a opção segura (backup) e explicar, antes de confirmar, o que será substituído em cada aparelho.
  - Links para Privacidade, Termos, Suporte e Preferências de métricas sempre no rodapé público, mesmo depois que o aviso de telemetria some.
- **Pronto quando:** quem lê a tela de dados sabe dizer onde estão os estudos, e nenhum conflito substitui dados sem dizer quais.

### 5.5 ✅ Acessibilidade e celular do paywall
- **Status:** o foco volta a quem abriu o paywall quando ele fecha pelo controlador de primeiro acesso (que desmonta a tela). A 390 px e a 320 px (zoom de 200%) não há rolagem lateral, o botão de fechar e os alvos têm 44 px; só os links dentro do texto legal são menores, o que a WCAG permite.
- **O que fazer:**
  - Devolver o foco ao botão que abriu o paywall também quando ele fecha pelo rodapé. Esc e Shift+Tab já funcionam.
  - Conferir a leitura do total, o botão de fechar e os alvos de toque a 390 px e com zoom de 200%.
- **Pronto quando:** o paywall e a tela do PIX passam nesse roteiro no celular e com leitor de tela.

---

## Ordem recomendada e marcos

| Marco | Inclui | Resultado |
|-------|--------|-----------|
| **M0: Configuração** | Fase 0 inteira | Recursos já publicados funcionando de verdade |
| **M1: Pronto para vender** | 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 2.7, mais o 0.5 | Primeira venda real com fluxo testado, alertas e oferta coerente |
| **M2: Primeiras conversões** | 2.1, 2.2, 2.3, 2.5, 2.6, 1.5 | Funil medido, teste grátis no ar e entrada sem atrito |
| **M3: Retenção** | 3.1, 3.2, 3.3, 2.4, 5.1, 5.4 | Cancelamentos medidos e reativação automática |
| **M4: Crescimento** | 4.1, 4.2, 4.3, 5.2, 5.3, 5.5, 4.4 | Aquisição orgânica e indicação |

Cada marco termina quando todos os seus itens atendem ao "pronto quando". Ao concluir um item, mova-o para o [PLANO-PUBLICACAO-SAAS.md](PLANO-PUBLICACAO-SAAS.md) como entregue.
