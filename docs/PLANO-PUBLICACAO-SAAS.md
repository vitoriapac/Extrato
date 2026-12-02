# Plano de Publicação SaaS, SEO e Crescimento — Extrato de Estudos

Este documento complementa o [PLANO-TRANSFORMACAO-SAAS.md](file:///c:/Users/vitor/Documents/Extrato/docs/PLANO-TRANSFORMACAO-SAAS.md) com o roteiro prático de **publicação em produção**, **SEO técnico** e **estratégias de melhoria e visibilidade** para transformar o Extrato de Estudos em um SaaS escalável.

---

## 1. Situação Atual vs. O que Falta para Publicar

- **Já pronto no repositório:**
  - Autenticação SaaS + Avatar (Clerk), Entitlements (`free` / `pro` / `mentor`), Cloud Sync *Local-First* (`state-sync`), Checkout PIX + Cartão (`abacatepay-checkout` / `abacatepay-webhook`), Catálogo de Editais na nuvem, Termos/Privacidade (LGPD/CDC), Landing Page ([landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html)), empacotamento fechado (`npm run build:prod` -> `dist/`) com configs para Cloudflare ([wrangler.jsonc](file:///c:/Users/vitor/Documents/Extrato/wrangler.jsonc)) e Vercel ([vercel.json](file:///c:/Users/vitor/Documents/Extrato/vercel.json)), e o Portal Privado [`/analytics.html`](file:///c:/Users/vitor/Documents/Extrato/analytics.html) (Etapas 1, 2 e 4).
- **Falta concluir antes/durante a publicação:**
  1. **Etapa 3 da Telemetria:** cliente PostHog opt-in (LGPD) + coleta própria no Supabase + endpoint `GET /analytics-summary` na `admin-api`.
  2. **Fase 10 (E-mails Transacionais):** integração com Resend (PIX Copia e Cola, recibo Pro, alertas `D-7`/`D-1` e `past_due`).
  3. **Arquivos de SEO na raiz:** `robots.txt`, `sitemap.xml`, imagem `og-preview.png` (`1200x630`) e inclusão no `scripts/build-prod.mjs`.
  4. **Provisionamento de Produção:** Supabase, Clerk, AbacatePay, Resend, DNS/SSL e variáveis de ambiente.

---

## 2. Roteiro de Publicação em Produção (4 Fases)

### Fase 1 — Fechamento Técnico e SEO Base (Pré-Deploy)
1. **Concluir Etapa 3 (PostHog + Telemetria Própria):**
   - Instrumentar eventos-chave na [landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html) e no app (`landing_cta_click`, `app_opened`, `first_session_completed`, `paywall_opened`, `pro_checkout_started`) apenas após consentimento LGPD.
   - Conectar o endpoint `GET /analytics-summary` ao [app-analytics-portal-service.ts](file:///c:/Users/vitor/Documents/Extrato/src/application/analytics/app-analytics-portal-service.ts).
2. **Concluir Fase 10 (Resend):**
   - Configurar SMTP do Resend no Clerk (OTP/redefinição de senha) e disparos transacionais nas Edge Functions.
3. **Criar ativos de SEO e incluí-los no `dist/`:**
   - Criar `robots.txt` liberando `/`, `/landing.html`, `/?legal=terms`, `/?legal=privacy` e **bloqueando** explicitamente `/analytics.html` e `/analytics` (`Disallow: /analytics`).
   - Criar `sitemap.xml` com as URLs públicas e atualizar `ROOT_FILES` em [build-prod.mjs](file:///c:/Users/vitor/Documents/Extrato/scripts/build-prod.mjs) para copiar `robots.txt` e `sitemap.xml` para `dist/`.
   - Gerar imagem `assets/og-preview.png` (`1200x630`) e validar todas as meta tags Open Graph, Twitter Cards e `<link rel="canonical">` em [landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html) e [index.html](file:///c:/Users/vitor/Documents/Extrato/index.html).

### Fase 2 — Infraestrutura, Domínio e Deploy
1. **Domínio e Hospedagem Estática (`dist/`):**
   - Publicar `dist/` na **Cloudflare Pages** (via `wrangler.jsonc`) ou **Vercel** (via `vercel.json`), garantindo HTTPS forçado e cabeçalhos de segurança (`_headers`).
2. **Backend e Identidade:**
   - Aplicar migrações SQL no **Supabase** de produção e publicar as Edge Functions (`state-sync`, `abacatepay-checkout`, `abacatepay-webhook`, `admin-api`).
   - Configurar **Clerk** com domínio customizado (`auth.seudominio.com.br`), webhook Svix apontando para o Supabase e `publicMetadata.role = "admin"` para sua conta administradora.
   - Configurar **AbacatePay** (chaves de produção + webhook) e **Resend** (registros DNS SPF, DKIM e DMARC).
3. **Observabilidade:**
   - Configurar Uptime Monitor (Better Uptime / UptimeRobot) na landing, no app e nos webhooks, mais Sentry opcional via `SENTRY_DSN`.

### Fase 3 — SEO Técnico Avançado e Indexação
1. **Dados Estruturados (Schema.org JSON-LD):**
   - Adicionar JSON-LD na [landing.html](file:///c:/Users/vitor/Documents/Extrato/landing.html) com `@type: "SoftwareApplication"` (categoria `EducationalApplication`, preço Free / Pro) e `@type: "FAQPage"` para ganhar *rich snippets* no Google.
2. **Google Search Console & Core Web Vitals:**
   - Verificar o domínio no Google Search Console e enviar `https://seudominio.com.br/sitemap.xml`.
   - Conferir LCP, INP e CLS da `landing.html` (garantindo fontes locais pré-carregadas e imagens otimizadas em WebP/PNG).
3. **Higiene de Rotas Privadas:**
   - Garantir `noindex, nofollow` (já aplicado em [analytics.html](file:///c:/Users/vitor/Documents/Extrato/analytics.html)) + bloqueio no `robots.txt` + autenticação obrigatória no servidor (`admin-api`).

### Fase 4 — Validação Pós-Deploy (Smoke Test)
1. Executar compra real via PIX de teste/produção e validar webhook + ativação Pro + recebimento do e-mail.
2. Acessar `/analytics.html`, autenticar como admin e confirmar dados reais no **Uso do App**, **Analytics de Estudo** e **Backoffice SaaS**.
3. Testar estorno (Art. 49 CDC) e sincronização entre dois dispositivos (desktop + celular).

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
