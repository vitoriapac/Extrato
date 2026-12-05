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
- **Por quê:** Vender apenas no PIX cria duas fricções críticas no Brasil: churn involuntário alto no Mensal (por esquecimento manual de pagamento) e barreira de desembolso à vista no Anual (`R$ 178,80`).
- **O que fazer:**
  - Concluir aprovação de cartão na AbacatePay (ou integrar provedor secundário só para cartão recorrente se necessário) e ativar `CARD_PAYMENTS_ENABLED = true` em `src/domain/billing/entitlements.ts`.
  - Garantir processamento de eventos `subscription.renewed`, `subscription.payment_failed` (`past_due` com carência de 3 dias) e cancelamento de `auto_renew` em `abacatepay-webhook`.
  - Exibir na tela de Minha Conta opções explícitas de troca de cartão, pausa ou cancelamento da renovação automática sem atrito.
- **Onde mexer:** `src/domain/billing/entitlements.ts`, `supabase/functions/abacatepay-checkout/index.ts`, `supabase/functions/abacatepay-webhook/index.ts`, `src/ui/components/AuthAccountModal.tsx`.
- **Dependências:** Aprovação comercial da modalidade Cartão na AbacatePay ou chave de produção de gateway equivalente.
- **Pronto quando:** Uma compra em 12x no Anual e uma assinatura recorrente Mensal ativam `payment_method = 'card'`, `auto_renew = true`, disparam renovação automática via webhook e entram na tolerância de 3 dias em caso de recusa simulada.

---

### Ideia 4 — Plano Intermediário ("Reta Final / Semestral" de 180 dias)
- **Por quê:** Concurseiros costumam estudar em ciclos de edital de 3 a 6 meses. Quem tem prova marcada para daqui a 4 meses sente o Anual (`R$ 178,80`) longo e o Mensal trabalhoso no PIX. Um pacote intermediário aumenta conversão total e ancora o Anual como melhor custo por mês (*Good-Better-Best*).
- **O que fazer:**
  - Analisar primeiro 30 dias do funil Anual vs. Mensal no painel admin e PostHog (Evitar fragmentar a oferta antes de ter baseline).
  - Modelar `pro_semiannual` (ex.: 183 dias, `R$ 99,90` à vista ou `6x` sem juros quando cartão estiver ativo) em `entitlements.ts`, `abacatepay-v2.ts` e `settle_billing_order`.
  - Testar na landing e no `PaywallModal` mantendo o Anual com selo de melhor economia e o Semestral como opção intermediária clara.
- **Onde mexer:** `src/domain/billing/entitlements.ts`, `supabase/functions/_shared/abacatepay-v2.ts`, `supabase/migrations/` (check constraint de `plan_id` e `durationDays` no `settle_billing_order`), `src/ui/components/PaywallModal.tsx`.
- **Dependências:** Funil (Ideia 9) + baseline de vendas PIX estável.
- **Pronto quando:** Teste controlado entre oferta com 2 planos vs. 3 planos demonstra ganho líquido de receita por visitante sem reduzir o share do Anual.

---

### Ideia 7 — Escala de `/editais/<concurso>` (30–50 Concursos) + Micro-ferramentas Gratuitas de SEO
- **Por quê:** As páginas estáticas `/editais/<concurso>` capturam intenção de busca exata com CAC próximo de zero. Hoje apenas 5 presets locais geram página; expandir para os concursos do catálogo em nuvem e adicionar calculadoras gratuitas multiplica o topo do funil orgânico.
- **O que fazer:**
  - Unificar os blueprints dos editais em nuvem para permitir importação direta via `/app?edital=<slug>`, gerando páginas estáticas em `scripts/build-edital-pages.mjs` para os 30–50 concursos mais buscados (INSS, PF, PRF, Correios, Receita Federal, TRFs, TJs, OAB, ENEM), todas no `sitemap.xml` com JSON-LD estruturado (`Course` / `EducationalOccupationalProgram` / `FAQPage` onde aplicável).
  - Criar 2 micro-ferramentas leves, indexáveis e sem login obrigatório:
    1. **Calculadora de Horas Líquidas até a Prova** (`/ferramentas/horas-ate-a-prova`)
    2. **Gerador de Ciclo de Estudos por Peso** (`/ferramentas/gerador-de-ciclo`)
  - Ambas trazem CTA direto *"Abrir esse plano grátis no Extrato"* preenchendo `/app` via parâmetros seguros de URL/sessão.
- **Onde mexer:** `scripts/build-edital-pages.mjs`, `src/application/subjects/cloud-catalog-service.ts`, novas rotas/entradas estáticas no build (`scripts/build-prod.mjs`) e `sitemap.xml`.
- **Dependências:** Revisão curada das disciplinas, pesos e cargas de cada novo edital.
- **Pronto quando:** Ao menos 30 páginas de editais e 2 micro-ferramentas passam no check de bundle/acessibilidade, estão no `sitemap.xml` submetido ao Search Console e enviam tráfego mensurado por `landing_cta_click` para o `/app`.

---

### Ideia 8 — Modo "Compartilhar com Mentor" (Link Somente-Leitura Revogável)
- **Por quê:** O projeto já contempla `planTier: 'mentor'` em `entitlements.ts`. Antes de construir um portal B2B multi-aluno completo, um link somente-leitura do extrato permite que alunos pagantes compartilhem progresso semanal com professores/mentores, validando demanda real e transformando mentores em canal de aquisição.
- **O que fazer:**
  - Criar tabela `public.mentor_share_links` com token opaco hashado (`token_hash`), `user_id`, `expires_at`, `revoked_at` e snapshot sanitizado (apenas resumo semanal/disciplinas/acertos, sem anotações pessoais ou dados sensíveis).
  - Edge Function pública `mentor-snapshot` (rate-limited por token) + visualização leve somente-leitura (`/mentor?token=...`) com chamada discreta *"Gerencie seus alunos no Extrato"*.
  - Controle de criação e revogação instantânea em 1 clique dentro de `AuthAccountModal` para assinantes Pro.
- **Onde mexer:** Nova migração SQL, `supabase/functions/mentor-snapshot/index.ts`, nova página/view enxuta de leitura e botão em `src/ui/components/AuthAccountModal.tsx`.
- **Dependências:** Base ativa de usuários Pro e validação de privacidade dos campos expostos.
- **Pronto quando:** Um aluno Pro gera o link, um mentor visualiza horas, acertos por disciplina e constância sem precisar de conta, e o aluno consegue revogar o link imediatamente.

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

### SEO #5 — Linkagem Cruzada entre Editais e Hubs por Carreira
- **Por quê:** Cada página `/editais/<id>` atualmente só aponta para `/editais` e `/`. Links cruzados entre concursos afins distribuem autoridade interna, aumentam páginas/sessão e evitam páginas isoladas quando o catálogo passar de 20 editais.
- **O que fazer:**
  - Adicionar grupo/carreira ao catálogo (`bancario`, `tribunais`, `policial`, `fiscal`, `administrativa`) e renderizar um bloco *"Editais relacionados"* no rodapé de cada página `/editais/<id>`.
  - Quando houver 20+ concursos, criar páginas de hub por carreira (`/editais/bancarios`, `/editais/policiais`, `/editais/tribunais`, `/editais/fiscais`) e destacar os 4 editais mais buscados diretamente na home (`/`) a até 2 cliques de distância.
- **Onde mexer:** `src/domain/exams/edital-pages.ts`, `scripts/build-edital-pages.mjs`, `src/domain/seo/sitemap.ts`, `src/landing.tsx`.
- **Pronto quando:** Nenhuma página `/editais/*` fica a mais de 2 cliques da home e cada página linka para 2–4 concursos da mesma área.

### SEO #7 — Enriquecimento Editorial Automático em `/editais/<id>`
- **Por quê:** Buscas de alto volume usam variações como *"edital verticalizado [concurso]"*, *"peso das matérias [concurso]"* e *"o que mais cai em [concurso]"*. Expor os tópicos principais abertos e resumir automaticamente onde focar reduz taxa de rejeição e melhora ranqueamento sem criar conteúdo repetitivo (*thin content*).
- **O que fazer:**
  - Inserir resumo calculado no topo (*"Onde concentrar o foco nesta prova"*) destacando automaticamente as 3 matérias que somam maior percentual da pontuação em `model.distribution`.
  - Renderizar as 2–3 matérias de maior peso com `<details open>` para deixar os principais tópicos imediatamente visíveis e rastreáveis na carga inicial.
  - Incorporar variações naturais no título/subtítulo (`"Edital verticalizado: matérias, pesos e plano de estudos"`).
- **Onde mexer:** `src/domain/exams/edital-pages.ts` e `tests/unit/edital-pages.test.js`.
- **Pronto quando:** Todas as páginas com distribuição oficial exibem o bloco calculado das top 3 matérias e suas 2 primeiras listas de tópicos vêm expandidas por padrão.

### SEO #8 — Escala Programática (30–50 Concursos) e Micro-ferramentas Gratuitas (`/ferramentas/*`)
- **Já entregue deste bloco:**
  - **5 guias práticos e comparativos em `/guias` ([src/domain/seo/guide-pages.ts](../src/domain/seo/guide-pages.ts)):** `/guias/como-montar-ciclo-de-estudos`, `/guias/revisao-espacada-sm2-concursos`, `/guias/caderno-de-erros-pratico`, `/guias/planilha-de-estudos-vs-extrato` e `/guias/como-estudar-por-edital-verticalizado`, com Schema `Article`/`FAQPage`/`BreadcrumbList`, links para editais reais e inclusão automática no `sitemap.xml`.
  - **Hub `/ferramentas` + 7 ferramentas gratuitas 100% client-side ([src/domain/seo/tool-pages.ts](../src/domain/seo/tool-pages.ts), [src/domain/tools/free-tools-calc.ts](../src/domain/tools/free-tools-calc.ts)):** `/ferramentas/horas-ate-a-prova`, `/ferramentas/ciclo-de-estudos`, `/ferramentas/nota-liquida-cebraspe`, `/ferramentas/calculadora-peso-edital`, `/ferramentas/meta-questoes-concurso`, `/ferramentas/diagnostico-plano-estudos` e `/ferramentas/modelo-caderno-de-erros` (A4 imprimível), todas com SSR + hidratação (`tools.bundle.js`), Schema `WebApplication`/`FAQPage` e inclusão no `sitemap.xml`.
- **Por quê:** Multiplicar o topo de funil orgânico nas buscas perenes de concursos brasileiros com utilidades reais 100% client-side e converter intenção direta em uso sem cadastro.
- **Próximas entregas do bloco (Micro-ferramentas Futuras & Escala de Editais):**
  - Expandir o catálogo público de editais com foco em concursos de alta demanda ainda ausentes.
  - **Backlog restante de micro-ferramentas:**
    - `/ferramentas/simulador-revisao-espacada` — **Simulador de Carga de Revisão (SM-2 vs 24h/7d/30d)** ilustrando a curva de revisões acumuladas ao longo de 12 semanas.
- **Onde mexer:** `scripts/build-edital-pages.mjs`, `src/application/subjects/cloud-catalog-service.ts`, novas rotas estáticas em `scripts/build-prod.mjs` e `src/domain/seo/sitemap.ts`.
- **Pronto quando:** As ferramentas passam no check de acessibilidade/bundle, entram no `sitemap.xml` e medem cliques de conversão (`landing_cta_click`).

### Operação SEO, Search Console, Bing & Otimização WebP de Imagens
- **O que fazer:**
  - Verificar propriedade e submeter `https://extratoestudos.com.br/sitemap.xml` no **Google Search Console** e no **Bing Webmaster Tools** (o índice do Bing alimenta diretamente a busca na web do ChatGPT).
  - Conferir no painel da Cloudflare (Security → Bots / WAF) se regras de *Bot Fight Mode* não estão desafiando `Googlebot`, `OAI-SearchBot`, `PerplexityBot` e `Claude-SearchBot`.
  - Converter os prints PNG de `assets/landing/` (`demo-proxima-acao.png`, `demo-previa-recuperacao.png`, `demo-execucao-hoje.png`, `demo-desempenho.png`) para **WebP** com `<picture>` (mantendo fallback `.png` para `og:image` e redes sociais) quando um encoder (`cwebp`/Sharp) for usado na rotina de assets.
- **Pronto quando:** Cobertura no Search Console e no Bing Webmaster Tools mostra `/`, `/editais/*`, `/ajuda`, `/privacidade` e `/termos` indexados sem erros de rastreamento.
