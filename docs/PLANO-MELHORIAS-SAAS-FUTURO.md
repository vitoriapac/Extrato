# Plano de Melhorias SaaS — Roadmap Futuro

Este documento complementa o [PLANO-EVOLUCAO-SAAS.md](PLANO-EVOLUCAO-SAAS.md), registrando o pacote de melhorias já implementado (Ideias 2, 3, 5 e 6) e detalhando o plano técnico das próximas alavancas de receita, aquisição orgânica e operação (Ideias 1, 4, 7, 8 e 9).

---

## Entregue nesta rodada (Ideias 2, 3, 5 e 6)

- **Ideia 2 — Arco de Ativação do Trial (7 dias) + Conexão Celular em 10s:**
  - Banner in-app acionável (`SubscriptionStatusBanner`) em chip no cabeçalho e em card dentro de `AuthAccountModal`, cobrindo trial ativo, urgência D-2/D-1 e retorno pós-teste sem perda de dados (`src/domain/billing/subscription-status-banner.ts`).
  - Cartão `ConnectMobileCard` dentro da conta Pro/Trial com gerador QR Code SVG puro (`src/domain/ui/qr-matrix.ts` + `src/ui/primitives/qr-code.tsx`) e link copiável.
  - E-mails D+0 (`buildTrialWelcomeEmail`) e pós-expiração D+7 (`buildTrialExpiredEmail`) no cron.
- **Ideia 3 — Medidores Suaves de Limite, Prévia Borrada de PDF e Microcopy Unificada:**
  - `PlanLimitMeter` na aba de Disciplinas (`X/8`) e no Caderno de Erros (`X/30`).
  - `PdfReportPreviewModal` exibindo métricas reais do estudante + blocos analíticos borrados antes de chamar o paywall.
  - Microcopy `"plano Gratuito"` unificada em `paywall-triggers.ts`, além dos gates explícitos `cloud_sync` e `pdf_syllabus`.
- **Ideia 5 — Régua de Renovação PIX e E-mails com Identidade Visual:**
  - Templates HTML responsivos com cabeçalho musgo, faixa laranja e CTA em 1 clique (`supabase/functions/_shared/email-layout.ts`).
  - Deep-links com ciclo (`?upgrade=pro&ciclo=mensal|anual`), lembretes D-7/D-1, recuperação D+2 (`buildPixExpiredRecoveryEmail`) e convite Mensal → Anual após >= 2 renovações mensais (`buildMonthlyToAnnualNudgeEmail`).
  - Chip in-app nos últimos 5 dias do período PIX.
- **Ideia 6 — Cartão Semanal 9:16 (Stories) + Programa de Indicação (+30 dias):**
  - Seletor Feed (`1200×630`) vs. Stories (`1080×1920`) em `WeeklyShareCardModal.tsx`, embutindo o link de indicação na imagem e na legenda.
  - Fluxo completo de indicação (`/app?ref=CODIGO` → `referral-storage.ts` → `abacatepay-checkout` → `settle_billing_order` concedendo +30 dias a ambos sem duplicidade em `public.referrals`), acompanhado do `ReferralCard` em `AuthAccountModal`.

> **Ativação em produção (infraestrutura Supabase):** aplicar `npx supabase db push --remote` (migração `20261206000000_referrals_and_lifecycle.sql`) e publicar as funções `npx supabase functions deploy abacatepay-checkout subscription-lifecycle-cron`.

---

## Roadmap Futuro Priorizado

### Ideia 1 — Cartão de Crédito com Recorrência Automática e Parcelamento em 12x
- **Status em código (06/12/2026):** implementado no backend e frontend, aguardando apenas a aprovação comercial da modalidade Cartão na AbacatePay para ligar a flag (`CARD_PAYMENTS_ENABLED = true` em `src/domain/billing/entitlements.ts` e secret `CARD_PAYMENTS_ENABLED=true` no Supabase).
  - `supabase/functions/_shared/abacatepay-v2.ts`: assinatura recorrente mensal via `/subscriptions/create`, cobrança parcelada no anual (12x) e semestral (6x), e `cancelProviderSubscription` via `/subscriptions/cancel`.
  - `supabase/functions/subscription-manage/index.ts` + `supabase/migrations/20261206060000_semiannual_and_card_subscriptions.sql`: autoatendimento em `AuthAccountModal.tsx` / `SaaSAccountIsland.tsx` para trocar método, pausar renovação por 30 dias ou cancelar renovação automática sem atrito.
  - `abacatepay-webhook` + `billing-guards.ts`: suporte a `subscriptionId`, `past_due` com 3 dias de carência e `intent: 'update_payment_method'`.
- **Pendência restante:** aprovação comercial de Cartão na AbacatePay, flip das flags `CARD_PAYMENTS_ENABLED` e validação de compra/renovação em produção.

---

### Ideia 4 — Plano Intermediário ("Reta Final / Semestral" de 180 dias)
- **Status em código (06/12/2026):** implementado como `pro_semiannual` (183 dias, `R$ 99,90` à vista no PIX ou até 6x de `R$ 16,65` no Cartão):
  - Modelado em `src/domain/billing/entitlements.ts` (`PRICING_PLANS.semiannual`, `SEMIANNUAL_SAVINGS_FORMATTED`, `planIdForCycle`), `abacatepay-v2.ts`, `abacatepay-checkout`, `weekly-digest.ts` e `subscription-lifecycle-cron`.
  - Migration `20261206060000_semiannual_and_card_subscriptions.sql` atualizando `billing_orders_plan_id_check` e os cálculos de 183 dias em `settle_billing_order`, `renew_billing_order` e `apply_order_refund`.
  - Exibição *Good-Better-Best* em `PaywallModal.tsx`, `landing.tsx`, `SalesLandingPage.tsx`, JSON-LD em `landing.html` e métricas em `admin-metrics.ts` / `AdminDashboardView.tsx`.
- **Pendência restante:** acompanhar os primeiros 30 dias de conversão no funil PostHog e painel admin; aplicar `npx supabase db push --remote` e redeployar as funções.

---

### Ideia 7 — Escala de `/editais/<concurso>` (30–50 Concursos) + Micro-ferramentas Gratuitas de SEO
- **Status em código (06/12/2026):** superado em escala com **226 editais estáticos** (incluindo `oab-exame-ordem` e `enem-matriz` via `scripts/editais/lotes/exames-nacionais.mjs`) e **8 micro-ferramentas gratuitas** em `/ferramentas/*`, ambas com handoff seguro para `/app` (`ciclo_gerador=1` e `horas_calc=1` sem mutar estado antes da confirmação).
- **Pendência restante:** submissão/acompanhamento do `sitemap.xml` no Search Console e monitoramento da conversão por `landing_cta_click` no PostHog.

---

### Ideia 8 — Modo "Compartilhar com Mentor" (Link Somente-Leitura Revogável)
- **Status em código (06/12/2026):** implementado em produção de código:
  - Migration `supabase/migrations/20261206070000_coupons_retention_and_mentor_links.sql` (`mentor_share_links`, `promo_coupons`, `cancellation_events` e auditoria de cupons no `settle_billing_order`).
  - Domínio `src/domain/mentor/mentor-snapshot.ts` (`buildSanitizedMentorSnapshot`), Edge Function `supabase/functions/mentor-snapshot/index.ts`, página pública leve `mentor.html` + `src/mentor.tsx` (`/mentor?token=...`) e controle de criação/revogação instantânea `MentorShareCard.tsx` dentro de `AuthAccountModal.tsx`.
  - Melhorias SaaS #2, #3, #4 e #5 entregues junto: handoffs não-destrutivos de ferramentas (`questoes_calc`, `pesos_calc`, `revisao_sim`), paywall contextual pela data da prova (`paywall-context.ts`) + cupons (`promo_coupons` + AbacatePay `/coupons`), retenção orientada ao motivo com oferta pessoal de **20% OFF** (`claim_retention_discount` -> `RET20...`), resumo semanal enriquecido com constância/sequência/pendências e mensagem pronta de indicação para WhatsApp em `ReferralCard.tsx`.
- **Pendência restante:** aplicar `npx supabase db push --remote` e publicar as funções (`abacatepay-checkout`, `subscription-manage`, `mentor-snapshot`, `admin-api`, `subscription-lifecycle-cron`).

---

### Ideia 9 — Funil PostHog, Ambiente de Staging/Smoke Test D-Zero e Gate `test:fast`
- **Por quê:** Otimizar preço ou paywall sem funil completo gera decisões no escuro; e rodar mudanças de billing/migrações direto em produção sem staging aumenta o risco operacional.
- **O que fazer:**
  - **Painel de Funil no PostHog (Fase 2.1):** acompanhar semanalmente `landing_cta_click -> app_opened -> study_session_completed (TTV < 60s) -> pdf_preview_opened / paywall_opened -> pro_trial_started -> trial_banner_cta_clicked -> pro_checkout_started -> pago`, segmentado por `utm_source` e `featureKey`.
  - **Staging + Smoke Test D-Zero (Fases 0.5, 1.1, 1.2):** provisionar branch/projeto de staging com `wrangler.staging.jsonc`, executar uma compra PIX real + estorno controlado em produção e integrar `tests/e2e/saas-money-flow.spec.js` antes de promoções à branch `production`.
  - **Gate `npm run test:fast` regulado:** `tests/config/test-tiers.json` regularizado no Sprint 1 (incluindo `admin-revenue-metrics.test.js`, `edital-pages.test.js`, `first-session-timing.test.js` e `free-tools.test.js`); manter `node scripts/check-test-tiers.mjs` verde em todo commit.
- **Onde mexer:** Painéis do PostHog, `wrangler.staging.jsonc`, `tests/e2e/saas-money-flow.spec.js`, `tests/config/test-tiers.json`.
- **Dependências:** Plano Supabase com Preview Branching ou projeto Supabase de staging dedicado.
- **Pronto quando:** O funil completo é revisado semanalmente, `npm run test:fast` passa 100% em menos de 120s e todo release valida staging + money flow antes de ir ao ar.


---

## Fundações de SEO entregues (Itens 1, 2, 3, 4, 6, 9 e 10)

- **SSR da Landing Page ([landing.html](landing.html) + [src/landing.tsx](../src/landing.tsx) + [scripts/render-public-seo.mjs](../scripts/render-public-seo.mjs)):** HTML completo pré-renderizado dentro de `#landing-root` no build com hidratação no cliente (`hydrate`), desbloqueando indexação em 1ª onda, citações de IA e melhor LCP.
- **Metadados & Open Graph completos:** `og:image`, `og:site_name`, `og:locale="pt_BR"` e `twitter:card="summary_large_image"` adicionados em [edital-pages.ts](../src/domain/exams/edital-pages.ts) e [ajuda.html](../ajuda.html) (com `canonical` e JSON-LD `WebPage` + `BreadcrumbList`).
- **Schema Markup atualizado:** `landing.html` ganhou `Organization`, `WebSite`, `SoftwareApplication` com os 3 preços/ofertas e `FAQPage` sincronizado; `Course` em `/editais/*` ganhou `offers` gratuito e `dateModified`.
- **`sitemap.xml` automatizado ([src/domain/seo/sitemap.ts](../src/domain/seo/sitemap.ts)):** gerado deterministicamente no `npm run build` a partir de `EDITAL_PAGE_IDS` + páginas públicas, incluindo `<lastmod>`.
- **Páginas legais estáticas (`/privacidade` e `/termos`):** [public-legal-pages.ts](../src/domain/seo/public-legal-pages.ts) gera `privacidade.html` e `termos.html` com canonical, OG, JSON-LD e links diretos na landing, ajuda, rodapés e `TelemetryConsentBanner`.
- **AI SEO / GEO (`robots.txt` + tabela HTML objetiva):** explicitados `OAI-SearchBot`, `PerplexityBot` e `Claude-SearchBot` em [robots.txt](../robots.txt) e adicionada seção `#comparativo-planos` na landing comparando Gratuito vs. Pro em tabela limpa.
- **Core Web Vitals e Cache:** preload de fontes `.woff2` em `landing.html`, `fetchpriority="high"` + `decoding="async"` na imagem principal do hero, `width`/`height` explícitos nas imagens da landing e cabeçalhos de cache em `_headers` para `/assets/*`, `/icons/*` e `/styles/*.css` em [build-prod.mjs](../scripts/build-prod.mjs).

---

## Roadmap Futuro de SEO (Itens 5, 7, 8 e Operação)

### SEO #5 — Linkagem Cruzada entre Editais e Hubs por Carreira (Entregue)
- **Entregue (05–06/12/2026):**
  - 8 hubs por carreira em `src/domain/exams/edital-careers.ts` (`/editais/policiais`, `tribunais`, `bancarios`, `fiscais`, `cnu`, `petroleo-energia`, `administrativo-legislativo`, `exames-nacionais`) e bloco *"Editais relacionados e próximos passos"* em `src/domain/exams/edital-pages.ts`.
  - Seção `#editais-populares` na home (`src/landing.tsx`) destacando os 4 editais mais buscados (`bb-escriturario`, `caixa-tbn`, `inss-tecnico`, `pf-agente-policia`) + atalhos para os hubs e link `/editais` no cabeçalho.

### SEO #7 — Enriquecimento Editorial Automático em `/editais/<id>` (Entregue)
- **Entregue (06/12/2026):**
  - Bloco calculado `.edital-focus-summary` (*"Onde concentrar o foco nesta prova"*) exibindo as top 3 matérias de `model.distribution` e a soma percentual na nota objetiva.
  - `selectPrioritySubjectIndices` abrindo por padrão (`<details open>`) as 2–3 matérias de maior peso e incorporação de `"Edital verticalizado: matérias, pesos e plano de estudos"` no título/subtítulo.

### SEO #8 — Escala Programática e Micro-ferramentas Gratuitas (`/ferramentas/*`) (Entregue)
- **Entregue (05–06/12/2026):**
  - **10 guias práticos e comparativos em `/guias`** (`src/domain/seo/guide-pages.ts`), incluindo comparativos BoFu (*Notion/Trello*, *Anki*, *Planilha*) e guias por banca (*Cebraspe*, *FGV*, *FCC*).
  - **Hub `/ferramentas` + 8 ferramentas gratuitas client-side** (`src/domain/seo/tool-pages.ts`, `src/domain/tools/free-tools-calc.ts`), incluindo `/ferramentas/simulador-revisao-espacada`, pré-preenchimento `?edital=<id>` a partir das páginas de edital e handoff direto para `/app` (`?ciclo_gerador=1` e `?horas_calc=1`).
  - **226 editais estáticos em `/editais/*`**, com FAQ determinístico (`FAQPage` + `.edital-faq`), links diretos para ferramentas com `?edital=<id>`, `oab-exame-ordem` (80 questões FGV) e `enem-matriz` (180 questões INEP + Redação).

### SEO Técnico, AI SEO (`/llms.txt`), OG Dedicadas & WebP (Entregue em código)
- **Entregue (06/12/2026):**
  - Gerador de `/llms.txt` dinâmico no build (`src/domain/seo/llms-txt.ts`), referenciado em `robots.txt` e empacotado em `dist/`.
  - Higiene de `sitemap.xml` (`src/domain/seo/sitemap.ts` excluindo `/app` e atualizando `PUBLIC_SEO_LASTMOD = '2026-12-06'`).
  - Imagens OG dedicadas (`assets/og/og-editais.png`, `og-ferramentas.png`, `og-guias.png`) e prints da landing convertidos para WebP com `<picture>` (`scripts/generate-seo-assets.mjs` + `src/landing.tsx`), além da remoção de `assets/landing/mesa-editorial.png` (1,91 MB sem uso).
  - Script `scripts/submit-indexnow.mjs` (`npm run seo:indexnow`) com dry-run e envio por lote (`--submit` com `INDEXNOW_KEY`).

### Operação Externa Pendente (Search Console, Bing, IndexNow & Cloudflare)
- **O que fazer manualmente em produção:**
  - Verificar propriedade e submeter `https://extratoestudos.com.br/sitemap.xml` no **Google Search Console** e no **Bing Webmaster Tools** (o índice do Bing alimenta diretamente a busca na web do ChatGPT).
  - Publicar a chave de verificação IndexNow e executar `INDEXNOW_KEY=<chave> node scripts/submit-indexnow.mjs --submit` após deploys com novos editais ou guias.
  - Conferir no painel da Cloudflare (Security → Bots / WAF) se regras de *Bot Fight Mode* não estão desafiando `Googlebot`, `OAI-SearchBot`, `PerplexityBot` e `Claude-SearchBot`.
- **Pronto quando:** Cobertura no Search Console e no Bing Webmaster Tools mostra `/`, `/editais/*`, `/ferramentas/*`, `/guias/*`, `/ajuda`, `/privacidade`, `/termos` e `/llms.txt` indexados sem erros de rastreamento.
