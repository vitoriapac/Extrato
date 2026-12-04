# Plano de Publicação SaaS, SEO e Crescimento — Extrato de Estudos

Os próximos passos estão em [PLANO-EVOLUCAO-SAAS.md](file:///c:/Users/vitor/Documents/Extrato/docs/PLANO-EVOLUCAO-SAAS.md). Este documento complementa o [PLANO-TRANSFORMACAO-SAAS.md](file:///c:/Users/vitor/Documents/Extrato/docs/PLANO-TRANSFORMACAO-SAAS.md) com o roteiro prático de **publicação em produção**, **SEO técnico** e **estratégias de melhoria e visibilidade** para transformar o Extrato de Estudos em um SaaS escalável.

---

## 1. Situação Atual vs. O que Falta para Publicar

- **Já pronto, configurado e publicado em produção:**
  - **Hospedagem e Publicação na Cloudflare:** projeto publicado e hospedado na **Cloudflare** a partir de `dist/` ([wrangler.jsonc](file:///c:/Users/vitor/Documents/Extrato/wrangler.jsonc), `npm run build:prod`), com CNPJ `69.987.492/0001-57` exibido no rodapé da landing e nos documentos legais.
  - **Supabase (`fdpjoixkwnewwmnmjcdg`):** 17 migrações SQL aplicadas (até `20261203060000`), 7 Edge Functions publicadas (incluindo `account-delete`), `pg_cron` + `pg_net` agendados e Portal [`/analytics.html`](file:///c:/Users/vitor/Documents/Extrato/analytics.html) validado com **Dados em produção**.
  - **Clerk, PostHog e Resend:** Clerk em produção (`pk_live_...` configurada, Third-Party Auth no Supabase e `role: "admin"`), PostHog US Cloud (projeto `785929`, `phc_...` configurada) e Resend (domínio verificado, `RESEND_API_KEY`, webhook e cron diário configurados).
  - **SEO, Google Search Console & Monitoramento:** [robots.txt](file:///c:/Users/vitor/Documents/Extrato/robots.txt), [sitemap.xml](file:///c:/Users/vitor/Documents/Extrato/sitemap.xml), Open Graph/JSON-LD em [landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html), Search Console e monitor de uptime configurados.
- **Pendente:**
  1. **AbacatePay (Produção — aguardando aprovação cadastral):** após aprovação, gerar `ABACATEPAY_API_KEY` + `ABACATEPAY_WEBHOOK_SECRET`, salvar nos secrets do Supabase, cadastrar o webhook `abacatepay-webhook` e executar o Smoke Test D-Zero (compra PIX + estorno). Até lá, checkout, sincronização em nuvem e resumo semanal pago ficam sem uso real.
  2. **Caixas de e-mail do domínio:** `extratoestudos.com.br` tem MX nulo, então `privacidade@` e `suporte@` (citados na Política de Privacidade) ainda não recebem mensagens. Configurar o roteamento de e-mail (ex.: Cloudflare Email Routing).
  3. **Validação em produção com conta real:** login pelo Clerk (Core 3), exclusão de conta (`account-delete`, depende de `CLERK_SECRET_KEY`) e primeiro envio do resumo semanal ainda não foram testados ponta a ponta.

---

## 2. Roteiro de Publicação em Produção (4 Fases)

### Fase 1 — Fechamento Técnico e SEO Base [Concluída em Código]
1. **Telemetria Dual (Etapa 3):** cliente PostHog opt-in ([posthog-client.ts](file:///c:/Users/vitor/Documents/Extrato/src/application/telemetry/posthog-client.ts)), migração SQL ([20261202000000_telemetry_and_email_logs.sql](file:///c:/Users/vitor/Documents/Extrato/supabase/migrations/20261202000000_telemetry_and_email_logs.sql)) e rota `GET /analytics-summary` na `admin-api` implementados.
2. **Motor de E-mails (Fase 10):** 8 templates aprovados em [email-templates.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/notifications/email-templates.ts), `resend-mailer.ts`, `resend-webhook` e `subscription-lifecycle-cron` implementados.
3. **Ativos de SEO no `dist/`:** [robots.txt](file:///c:/Users/vitor/Documents/Extrato/robots.txt), [sitemap.xml](file:///c:/Users/vitor/Documents/Extrato/sitemap.xml), meta tags Open Graph/Twitter, canonicals e JSON-LD (`SoftwareApplication` + `FAQPage`) já incluídos no [build-prod.mjs](file:///c:/Users/vitor/Documents/Extrato/scripts/build-prod.mjs).

### Fase 2 — Infraestrutura, Domínio e Deploy
1. **Domínio e Hospedagem Estática (`dist/`) [Concluído na Cloudflare]:**
   - Projeto já publicado e hospedado na **Cloudflare** via [wrangler.jsonc](file:///c:/Users/vitor/Documents/Extrato/wrangler.jsonc), servindo `dist/` com HTTPS e cabeçalhos de segurança.
2. **Backend, Identidade, E-mails e Telemetria [Concluído — falta apenas AbacatePay]:**
   - [x] **Supabase (`fdpjoixkwnewwmnmjcdg`):** migrações SQL aplicadas e Edge Functions publicadas.
   - [x] **Clerk:** instância de produção com domínio customizado, Third-Party Auth no Supabase e `role: "admin"` configurado.
   - [x] **Resend:** domínio verificado, `RESEND_API_KEY`, `resend-webhook` e `subscription-lifecycle-cron` configurados via `pg_cron`.
   - [x] **PostHog:** projeto `785929` (US Cloud) configurado em [saas-public-config.ts](file:///c:/Users/vitor/Documents/Extrato/src/config/saas-public-config.ts).
   - [ ] **AbacatePay:** aguardando aprovação da conta em produção para salvar `ABACATEPAY_API_KEY` + `ABACATEPAY_WEBHOOK_SECRET` e cadastrar o webhook.
3. **Observabilidade [Concluído]:**
   - [x] Monitor de Uptime configurado na landing e no app.

### Fase 3 — SEO Técnico Avançado e Indexação [Concluída]
1. **Dados Estruturados (Schema.org JSON-LD):**
   - [x] JSON-LD (`SoftwareApplication` + `FAQPage`) publicado em [landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html).
2. **Google Search Console & Core Web Vitals:**
   - [x] Domínio verificado no Google Search Console e `sitemap.xml` enviado.
3. **Higiene de Rotas Privadas:**
   - [x] `noindex, nofollow` em [analytics.html](file:///c:/Users/vitor/Documents/Extrato/analytics.html), bloqueio em [robots.txt](file:///c:/Users/vitor/Documents/Extrato/robots.txt) e autenticação obrigatória em `admin-api`.

### Fase 4 — Validação Pós-Deploy (Smoke Test)
1. [ ] Executar compra real via PIX após aprovação da AbacatePay e validar webhook + ativação Pro + recebimento do e-mail.
2. [x] Acessar `/analytics.html`, autenticar como admin e confirmar **Dados em produção**.
3. [ ] Testar estorno (Art. 49 CDC) e sincronização entre dois dispositivos (desktop + celular).

---

## 3. Melhorias Recomendadas para Consolidar como SaaS

1. **Onboarding de 60 Segundos ("Aha! Moment"):**
   - Reduzir o atrito entre `landing.html` e a primeira sessão: permitir que o visitante escolha um edital oficial (ou entre no Modo Demo) e conclua um bloco de estudo ou veja seu Índice de Prontidão em menos de 1 minuto antes de pedir cadastro.
2. **Paywall Contextual Orientado a Valor:**
   - Em vez de apenas bloquear recursos, mostrar uma prévia parcial do resultado (ex.: no Simulador *What-If* ou ao passar de 8 disciplinas) explicando o ganho concreto do plano Pro, com troca rápida entre **PIX** e **Cartão 12x**.
3. **Régua de Retenção e Recuperação de Receita:**
   - Automatizar o ciclo de vida: e-mail semanal de progresso (*opt-in*), lembretes `D-7` e `D-1` para assinantes PIX (que não têm renovação automática) e link direto de recuperação quando o cartão entrar em `past_due`.
4. **Módulo B2B para Mentorias (Fase 6 — Atualização Posterior v1.1):**
   - Mantido no roadmap para uma atualização logo após a estabilização do lançamento B2C: cada mentor pagante (ticket R$ 149–399/mês) traz dezenas de alunos para dentro da plataforma, criando crescimento B2B2C previsível.

---

## 4. Estratégias para Dar Mais Visibilidade ao Projeto

1. **SEO Programático de Editais (Maior Alavanca Orgânica):**
   - Aproveitar o catálogo de editais já existente para gerar páginas públicas estáticas e indexáveis por concurso (ex.: `/editais/policia-federal`, `/editais/tj-sp`, `/editais/receita-federal`, `/editais/inss`), contendo:
     - Matérias cobradas, peso sugerido e distribuição de horas.
     - Botão **"Importar este edital no Extrato"** abrindo o app já pré-configurado.
   - Concurseiros pesquisam diariamente *"edital verticalizado [concurso]"* e *"como organizar matérias [concurso]"* — essas páginas capturam tráfego qualificado de graça.
2. **Micro-ferramentas Gratuitas de Topo de Funil:**
   - Criar 1 ou 2 páginas leves e indexáveis (ex.: *"Calculadora de Horas Líquidas até a Prova"* ou *"Gerador de Ciclo de Estudos"*), com CTA para salvar o plano gratuitamente no Extrato de Estudos.
3. **Cartão Compartilhável ("Extrato da Semana"):**
   - Botão dentro do app para gerar uma imagem limpa de resumo semanal/mensal (horas estudadas, *streak*, questões resolvidas) pronta para Instagram Stories, X e grupos de Telegram/WhatsApp, com URL discreta do app.
4. **Distribuição em Comunidades, Afiliados e Conteúdo Curto:**
   - Parcerias com professores/mentores independentes usando links rastreados por `utm_source` / código de indicação medidos no PostHog (`/analytics.html`).
   - Vídeos curtos (Reels/TikTok/Shorts) mostrando dores reais: *"por que sua planilha de estudos não te mostra se você vai passar"* vs. o **Índice de Prontidão** e o **Caderno de Erros SM-2**.
5. **Publicação nas Lojas (Google Play / App Store via TWA/Capacitor):**
   - Estar presente nas buscas das lojas por *"cronograma de estudos concursos"* e *"caderno de erros"* amplia muito a descoberta orgânica mobile.

---

## 5. Backlog Aprovado de Evolução SaaS (Próximas Entregas)

### Prioridade 1 — Ativação, Conversão e Pagamentos [Concluída em Código; pagamentos aguardam AbacatePay]
- [x] **Consentimento LGPD discreto (PostHog):** banner leve ([TelemetryConsentBanner.tsx](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/TelemetryConsentBanner.tsx)) na [landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html) e no app gravando `extrato_telemetry_consent_v1` para habilitar a captura completa de funil no [posthog-client.ts](file:///c:/Users/vitor/Documents/Extrato/src/application/telemetry/posthog-client.ts).
- [x] **CTAs da Landing para Upgrade Direto:** botão do plano Pro na landing ([landing.tsx](file:///c:/Users/vitor/Documents/Extrato/src/landing.tsx)) apontando para `/app?upgrade=pro` abrindo o [PaywallModal](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/PaywallModal.tsx) automaticamente.
- [x] **Gatilhos de Paywall nos Limites do Plano Free:** helper [paywall-triggers.ts](file:///c:/Users/vitor/Documents/Extrato/src/application/billing/paywall-triggers.ts) disparando `extrato:open-paywall` nos limites definidos em [entitlements.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/billing/entitlements.ts) (9ª disciplina, 2º concurso, 31º flashcard, Simulador *What-If* e Exportação PDF).
- [ ] **PIX Copia e Cola Inline:** QR Code/Copia e Cola no [PaywallModal](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/PaywallModal.tsx) pronto em código; só funciona depois da aprovação da AbacatePay.
- [x] **Pré-reserva do Pro:** e-mail gravado no servidor (`public.pro_waitlist` via `join_pro_waitlist`) e evento próprio `pro_waitlist_joined`.

### Prioridade 2 — Retenção e Hábito
- [x] **Cloud Sync + Badge no Cabeçalho (código):** [cloud-saas-provider.ts](file:///c:/Users/vitor/Documents/Extrato/src/storage/cloud-saas-provider.ts) ligado ao salvamento do app (push/pull em [wire-cloud-saas-sync.ts](file:///c:/Users/vitor/Documents/Extrato/src/bootstrap/wire-cloud-saas-sync.ts)) e [CloudSyncBadge.tsx](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/CloudSyncBadge.tsx) na sessão do [SaaSAccountIsland.tsx](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/SaaSAccountIsland.tsx). Só roda para assinantes Pro, então depende da AbacatePay para uso real.
- [x] **Opt-in do Resumo Semanal (`weekly_study_digest`):** preferência e totais da semana gravados no perfil (`set_weekly_digest`), envio às segundas pelo `subscription-lifecycle-cron` via Resend. Primeiro envio real ainda não observado.
- [x] **Cartão Compartilhável ("Extrato da Semana"):** geração de imagem PNG limpa ([weekly-share-card.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/analytics/weekly-share-card.ts) e [WeeklyShareCardModal.tsx](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/WeeklyShareCardModal.tsx)) com horas estudadas, *streak* e taxa de acerto para compartilhamento social.

### Prioridade 3 — Escala Orgânica e B2B (v1.1+)
- [ ] **SEO Programático de Editais:** páginas públicas indexáveis (`/editais/<concurso>`) geradas a partir do catálogo oficial com CTA de importação em 1 clique.
- [ ] **Módulo B2B para Mentorias (Fase 6):** *Painel do Mentor* para turmas e acompanhamento por risco de abandono.
- [ ] **Publicação Mobile (Fase 7):** empacotamento TWA/Capacitor para Google Play e App Store.
