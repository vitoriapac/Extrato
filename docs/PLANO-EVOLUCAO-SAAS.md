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
| 0.5 | AbacatePay em produção | Após a aprovação: `ABACATEPAY_API_KEY` e `ABACATEPAY_WEBHOOK_SECRET` nos secrets do Supabase, mais o webhook cadastrado | Uma compra PIX real ativa o Pro e o estorno funciona (Smoke Test D-Zero) |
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
- **Status:** alertas por e-mail (Resend) em 5xx das funções e falhas de envio do cron; erros do navegador no PostHog (`client_error`). Falta o segredo `OPS_ALERT_EMAIL` e o alerta de tendência no PostHog.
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

### 1.5 🔧 Publicação automatizada (CI/CD)
- **Status:** `promote-production.yml` avança o branch `production` depois do CI (e do teste em staging). Falta trocar o production branch no Cloudflare.
- **O que fazer:** um workflow que, a cada push na main, roda o typecheck, os testes unitários e o build, e publica em staging. A publicação em produção fica com aprovação manual.
- **Onde:** `.github/workflows/deploy.yml`.
- **Pronto quando:** nenhum deploy de produção acontece sem os testes passando.

---

## Fase 2: Conversão

O objetivo é transformar visitantes e usuários Free em assinantes, medindo cada passo.

### 2.1 Funil no PostHog (primeiro, antes de mudar preço ou paywall)
- **Por quê:** os eventos já existem, mas ninguém olha o funil.
- **O que fazer:**
  - Montar no PostHog o funil `landing_cta_click → app_opened → paywall_opened → pro_checkout_started`, com `pro_waitlist_joined` como saída alternativa.
  - Medir a conversão por origem (`utm_source`).
- **Pronto quando:** existe um painel com a taxa de cada etapa, revisado toda semana.

### 2.2 🔧 Teste grátis do Pro por 7 dias, sem cartão
- **Status:** código pronto (migração `20261205000000_pro_trial.sql`, botão no paywall, avisos D-2/D-0 e volta ao Free no cron). Falta aplicar a migração e publicar o cron e o site.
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

### 2.3 🔧 Paywall que mostra o resultado
- **Status:** pronto no código. No Free o simulador abre com o cenário padrão (+30 min, 30 dias, 80%) completo; os outros presets têm cadeado e +60/+90 min aparecem borrados, e tocar neles abre o paywall. O paywall da 9ª disciplina explica o que muda com o Pro. Falta publicar e medir no funil (2.1).
- **Por quê:** bloquear sem mostrar o ganho converte pouco.
- **O que fazer:**
  - No simulador "E se?", mostrar o primeiro cenário completo e borrar os demais.
  - Na 9ª disciplina, explicar o que muda com o Pro.
  - Usar o texto do contrato de microcopy.
- **Onde:** [paywall-triggers.ts](../src/application/billing/paywall-triggers.ts), `what-if-controller.ts`, `subjects-tab-controller.ts` e [MICROCOPY-CONTRACT.md](MICROCOPY-CONTRACT.md).
- **Pronto quando:** cada gatilho mostra uma prévia concreta, e o funil (2.1) mede a diferença.

### 2.4 Plano anual em destaque
- **O que fazer:** deixar o anual selecionado por padrão no paywall, mostrar a economia em reais e manter o cartão em 12x visível.
- **Onde:** [PaywallModal.tsx](../src/ui/components/PaywallModal.tsx) e a landing.
- **Pronto quando:** a proporção entre anual e mensal aparece no painel de receita (5.1).

---

## Fase 3: Retenção

O objetivo é que quem assina continue estudando e continue pagando.

### 3.1 Onboarding em até 60 segundos
- **O que fazer:** levar o visitante a escolher um edital oficial (ou entrar no Modo Demo) e concluir o primeiro bloco de estudo, ou ver o Índice de Prontidão, antes de pedir cadastro.
- **Onde:** os fluxos de primeiro acesso (`first-access-views`) e o catálogo de editais.
- **Pronto quando:** a mediana do tempo até a primeira sessão concluída fica abaixo de 60 segundos (medido com `study_session_completed`).

### 3.2 E-mails de reativação
- **O que fazer:**
  - Avisar quem passou 7 dias sem estudar, só para quem ativou o resumo semanal ou deu um consentimento equivalente.
  - Mandar um lembrete 30 dias antes da data da prova, se ela estiver cadastrada.
- **Onde:** `subscription-lifecycle-cron` (nova regra) e os totais que já chegam por `set_weekly_digest`. A data da prova precisaria entrar no resumo enviado pelo app.
- **Pronto quando:** os envios aparecem em `email_logs` com dedupe por período e com link para desligar.

### 3.3 Pesquisa de cancelamento
- **O que fazer:** ao cancelar a renovação, perguntar o motivo em um clique (preço, não uso mais, falta recurso, passei na prova, outro) e oferecer, quando fizer sentido, uma pausa ou o plano anual.
- **Onde:** o fluxo de "Cancelar renovação" em [AuthAccountModal.tsx](../src/ui/components/AuthAccountModal.tsx), mais um evento `pro_cancel_reason`, que entra na lista de eventos aceitos de `sanitize_app_usage_event`.
- **Pronto quando:** os motivos aparecem agrupados no painel do admin.

---

## Fase 4: Crescimento orgânico

O objetivo é trazer visitantes qualificados sem depender de anúncios.

### 4.1 Páginas públicas de editais (`/editais/<concurso>`)
- **Por quê:** é a maior alavanca de busca orgânica, e o catálogo de editais já existe.
- **O que fazer:**
  - Gerar no build uma página estática por edital, com matérias, pesos, horas sugeridas, JSON-LD e o botão "Importar no Extrato", que abre o app já configurado.
  - Incluir as páginas no `sitemap.xml`.
- **Onde:** [build-prod.mjs](../scripts/build-prod.mjs) (geração), o catálogo de editais e `sitemap.xml`.
- **Pronto quando:** as páginas aparecem indexadas no Search Console e o clique em "Importar" é medido.

### 4.2 Programa de indicação
- **O que fazer:** cada assinante ganha um link com código. Quando um indicado assina, os dois ganham um mês de Pro. O cartão compartilhável da semana leva o link.
- **Onde:** migração nova (tabela de indicações e uma extensão de período em `settle_billing_order`), o checkout (código) e [WeeklyShareCardModal.tsx](../src/ui/components/WeeklyShareCardModal.tsx).
- **Pronto quando:** uma assinatura indicada estende o período dos dois automaticamente.
- **Depende de:** 0.5 (cobrança real).

### 4.3 Afiliados e mentores (antes do módulo B2B)
- **O que fazer:** links com `utm_source` e código de afiliado medidos no PostHog, mais um relatório mensal por afiliado.
- **Pronto quando:** existe um relatório de conversões por afiliado. Com tração comprovada, segue para o módulo B2B (Fase 6 do plano de transformação).

### 4.4 Micro-ferramentas gratuitas
- **O que fazer:** páginas leves e indexáveis, como a "Calculadora de horas líquidas até a prova" e o "Gerador de ciclo de estudos", com chamada para salvar o plano no Extrato.

---

## Fase 5: Operação e confiança

### 5.1 Painel de receita no admin
- **O que fazer:** mostrar MRR, assinaturas novas, cancelamentos, proporção entre anual e mensal, inadimplentes no período de tolerância e testes grátis em andamento, ao lado das métricas de uso que já existem.
- **Onde:** `admin-api` (uma nova rota que lê `billing_orders` e `profiles`, só para admin) e o portal `/analytics.html`.
- **Pronto quando:** os números batem com o extrato da AbacatePay de um mês fechado.

### 5.2 Exportação de dados em autoatendimento (LGPD art. 18)
- **O que fazer:** um botão "Baixar meus dados" em "Minha conta", que junta o estado local, o perfil e o histórico de cobranças da nuvem num JSON.
- **Onde:** uma nova Edge Function `account-export` (autenticada como a `account-delete`) e o botão no modal.
- **Pronto quando:** o arquivo inclui tudo o que o banco guarda sobre o titular.

### 5.3 Página de status e central de ajuda
- **O que fazer:**
  - Uma página de status (o monitor de uptime já existe).
  - Uma central de ajuda curta: PIX, estorno em 7 dias, sincronização entre aparelhos, exclusão de conta e login com Google em navegadores de apps.
- **Pronto quando:** a central tem link no rodapé, no paywall e na tela de conta.

---

## Ordem recomendada e marcos

| Marco | Inclui | Resultado |
|-------|--------|-----------|
| **M0: Configuração** | Fase 0 inteira | Recursos já publicados funcionando de verdade |
| **M1: Pronto para vender** | 1.1, 1.2, 1.3, 1.4, mais o 0.5 | Primeira venda real com fluxo testado e alertas |
| **M2: Primeiras conversões** | 2.1, 2.2, 2.3, 1.5 | Funil medido e teste grátis no ar |
| **M3: Retenção** | 3.1, 3.2, 3.3, 2.4, 5.1 | Cancelamentos medidos e reativação automática |
| **M4: Crescimento** | 4.1, 4.2, 4.3, 5.2, 5.3, 4.4 | Aquisição orgânica e indicação |

Cada marco termina quando todos os seus itens atendem ao "pronto quando". Ao concluir um item, mova-o para o [PLANO-PUBLICACAO-SAAS.md](PLANO-PUBLICACAO-SAAS.md) como entregue.
