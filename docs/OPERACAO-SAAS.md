# Operação do SaaS: staging, publicação, alertas e backup

Roteiro da Fase 1 do [PLANO-EVOLUCAO-SAAS.md](PLANO-EVOLUCAO-SAAS.md). Produção é o projeto Supabase `fdpjoixkwnewwmnmjcdg`, a instância de produção do Clerk e a conta real da AbacatePay.

## 1. Staging com branch do Supabase (item 1.2)

O staging é um **branch de preview** do projeto de produção, criado na hora do teste e apagado em seguida. O branch tem banco, Auth, Edge Functions e segredos próprios, todos isolados da produção, e começa sem nenhum dado dela.

- **Custo:** o branching exige o plano Pro do Supabase. O branch é cobrado por hora (Micro, a partir de US$ 0,01344/h) e fica fora do spend cap. Um branch aberto por 2 horas custa centavos; um branch esquecido aberto custa uns US$ 10 por mês.
- **Sem site de staging:** a URL do branch muda a cada criação, então o `STAGING_CONFIG` do site fica vazio. O teste roda direto contra a API (seção 2).
- **Clerk e AbacatePay:** o branch usa a instância de desenvolvimento do Clerk e o dev mode da AbacatePay. Prepare isso uma vez:
  1. No Clerk, abra a instância *Development* e personalize o token de sessão com `"email": "{{user.primary_email_address}}"`.
  2. Na AbacatePay, ative o dev mode e crie uma chave de API.

### A cada teste (antes de uma migração ou de mexer em pagamento)

1. **Criar o branch** e anotar o ref dele (coluna *BRANCH PROJECT ID*):
   ```powershell
   npx supabase --experimental branches create staging
   ```
   ```powershell
   npx supabase --experimental branches list
   ```
   O branch nasce com as migrações já aplicadas em produção. Para testar uma migração nova, rode depois `npx supabase db push --db-url "<connection string do branch>"`.
2. **Funções e segredos** no branch:
   ```powershell
   npx supabase functions deploy --project-ref <ref-do-branch>
   ```
   ```powershell
   npx supabase secrets set --project-ref <ref-do-branch> ABACATEPAY_API_KEY=<chave-dev> ABACATEPAY_WEBHOOK_SECRET=<um-segredo> CLERK_SECRET_KEY=<sk_test_…> APP_BASE_URL=http://localhost:4173/app CRON_SECRET=<aleatório>
   ```
   Para testar os alertas, acrescente `RESEND_API_KEY` e `OPS_ALERT_EMAIL`.
3. **Clerk no banco do branch:** abra o branch no painel (seletor de branch no topo), vá em Authentication > Third-party Auth e adicione o Clerk com o domínio da instância de desenvolvimento.
4. **Rodar o teste** da seção 2 com as variáveis apontando para o branch: `STAGING_SUPABASE_URL=https://<ref-do-branch>.supabase.co`, a chave publicável do branch (em Settings > API, com o branch selecionado) e o mesmo segredo de webhook do passo 2. O webhook da AbacatePay não precisa apontar para o branch, porque o teste o simula.
5. **Apagar o branch:**
   ```powershell
   npx supabase --experimental branches delete staging
   ```

### Rotina de mudança no banco

Primeiro no branch (passos 1 a 4), depois em produção com `npx supabase db push --remote`. Não há mais ensaio direto no banco de produção.

## 2. Teste do fluxo de dinheiro (item 1.1)

[scripts/smoke-money-flow.mjs](../scripts/smoke-money-flow.mjs) percorre o fluxo completo:

1. Cria um usuário de teste no Clerk.
2. Confirma que a conta Free não sincroniza.
3. Cria o checkout PIX mensal.
4. Envia um webhook com o valor errado, que deve ser ignorado.
5. Envia o webhook de pagamento, e depois o repete (idempotência).
6. Confirma que o Pro sincroniza (push e pull).
7. Envia o reembolso e confirma que a conta volta para Free.
8. Exclui a conta.

O script se recusa a rodar contra o projeto de produção ou com uma chave `sk_live_`. Para rodar localmente:

```powershell
$env:STAGING_SUPABASE_URL='https://<ref>.supabase.co'; $env:STAGING_SUPABASE_ANON_KEY='…'; $env:STAGING_CLERK_SECRET_KEY='sk_test_…'; $env:STAGING_ABACATEPAY_WEBHOOK_SECRET='…'; node scripts/smoke-money-flow.mjs
```

Limites:

- O webhook é simulado: o PIX em si não é pago. O pagamento real de ponta a ponta continua sendo a compra de R$ 19,90 com reembolso (item 0.5).
- Renovação não entra no teste, porque com PIX só não há renovação automática.

## 3. Publicação (item 1.5)

- O workflow [promote-production.yml](../.github/workflows/promote-production.yml) roda depois que o CI passa num push na `main`. Se os segredos `STAGING_*` existirem no GitHub, ele roda antes o teste da seção 2. Depois, avança o branch `production` (só fast-forward).
- **Configurar uma vez:**
  1. No Cloudflare, abra Workers & Pages > o worker do site > Settings > Builds.
  2. Troque o *production branch* de `main` para `production`.
  3. Deixe os builds de outros branches ligados.

  Pushes na `main` passam a gerar só um preview. O preview usa o backend de produção, e o login do Clerk de produção só funciona no domínio próprio, então ele serve para conferir telas, não pagamento. O domínio próprio só muda quando `production` avança.
- **Teste antes de publicar:** com o branch do Supabase, que só existe durante o teste, não cadastre os segredos `STAGING_*` no GitHub. Rode a seção 2 à mão antes de mudanças em pagamento ou no banco.
- **Publicar à mão**, por exemplo depois de corrigir um teste instável: Actions > Promote to production > Run workflow, a partir da `main`.
- **Voltar uma versão:** no Cloudflare, abra Deployments e use *Rollback* na versão anterior. Isso não mexe no Git.

## 4. Alertas (item 1.3)

- **Edge Functions:** todas usam `serveWithAlerts` ([ops-alert.ts](../supabase/functions/_shared/ops-alert.ts)). Qualquer resposta 5xx ou exceção não tratada envia um e-mail pelo Resend para o segredo `OPS_ALERT_EMAIL`, no máximo um por função, status e hora. Sem o segredo, nada é enviado.
- **Cron:** e-mails que o Resend recusou geram um alerta ao fim da execução.
- **Navegador:** erros de JavaScript não tratados vão ao PostHog como `client_error`. Eles saem só com consentimento de telemetria, no máximo 5 por página, sem dados de estudo (só a mensagem truncada e o arquivo). Para ser avisado, crie no PostHog um alerta de tendência sobre esse evento.
- **Não coberto ainda:**
  - Cron que deixou de rodar. Para conferir: `select * from cron.job_run_details order by start_time desc limit 20;`
  - Picos de 401 no `state-sync`, que não são 5xx.
- **Para testar:** num branch (seção 1), apague o segredo `ABACATEPAY_API_KEY` e tente um checkout. A função responde 500 e o e-mail deve chegar em poucos segundos. Depois, recoloque o segredo.

## 5. Backup e restauração (item 1.4)

- **No plano Free:** o Supabase não oferece backup para baixar. O backup é manual, um dump lógico:
  ```powershell
  npx supabase db dump --linked -f backup-schema.sql
  npx supabase db dump --linked --data-only -f backup-dados.sql
  ```
  Guarde os arquivos fora do repositório, criptografados: eles têm dados pessoais. Faça antes de cada migração arriscada e uma vez por semana.
- **No plano Pro** (necessário para o branch da seção 1):
  1. O backup diário por 7 dias já vem incluído.
  2. Ative o PITR (Database > Backups > Point in time), que permite restaurar até um minuto específico.
  3. Registre aqui a data em que foi ativado.
- **Ensaio de restauração** (fazer uma vez e registrar abaixo):
  1. Gere os dois dumps de produção.
  2. Crie um branch (seção 1, passo 1). Ele já tem o schema das migrações, então só os dados entram:
     ```powershell
     psql "<connection string do branch>" -f backup-dados.sql
     ```
  3. Compare as contagens dos dois lados: `select count(*) from profiles;`, `billing_orders` e `user_study_states`.
  4. Rode o teste da seção 2 contra o branch restaurado e apague o branch.
- **Registro dos ensaios:**

  | Data | Quem | Resultado |
  |---|---|---|
  | — | — | ainda não executado |

## 6. Redirecionamento `www` → domínio raiz (301)

Como o Extrato é **Local-First** (`IndexedDB` e `localStorage` isolados por origem) e a sessão do Clerk é vinculada ao domínio principal, servir o app simultaneamente em `https://extratoestudos.com.br` e `https://www.extratoestudos.com.br` fragmenta estudos locais, autenticação e sinais canônicos de SEO.

Por usar **Cloudflare Workers Static Assets** (`wrangler.jsonc`), o arquivo `_redirects` **não** suporta redirecionamento entre hostnames completos (`www.` → raiz). A regra precisa ficar na borda em **Redirect Rules**:

1. No painel da Cloudflare, confirme em **DNS → Records** que existe um registro para `www` com **Proxy ativo (nuvem laranja)** (ex.: `A` apontando para `192.0.2.1` ou `AAAA` para `100::` se for só redirect).
2. Acesse **Rules → Redirect Rules → Create rule**.
3. Use o template **Redirect from WWW to Root** (ou configure manualmente: *Hostname equals* `www.extratoestudos.com.br` → Dynamic redirect `concat("https://extratoestudos.com.br", http.request.uri.path)` preservando query string e com **Status code `301`**).
4. Valide `curl -I https://www.extratoestudos.com.br/app?demo=1` retornando `HTTP/2 301` com `location: https://extratoestudos.com.br/app?demo=1`.
5. Somente após o 301 estar ativo em produção, remova a entrada `www.extratoestudos.com.br` de `wrangler.jsonc`.

## 7. Checklist de Deploy Backend & Smoke Test D-Zero (Sprint 2)

Antes de liberar tráfego pago ou campanhas externas após alterar funções/migrações:

1. **Conferir migrações pendentes no projeto vinculado (`fdpjoixkwnewwmnmjcdg`):**
   ```powershell
   npx supabase migration list --linked
   npx supabase db push --remote
   ```
   *(Confirme antes que o backup lógico da seção 5 foi atualizado caso haja novas tabelas ou políticas RLS.)*

2. **Publicar Edge Functions endurecidas:**
   ```powershell
   npx supabase functions deploy abacatepay-checkout state-sync
   ```
   - `abacatepay-checkout`: lê o segredo opcional `CARD_PAYMENTS_ENABLED` (padrão `false`; só altere para `true` quando a conta AbacatePay estiver aprovada para cartão) e bloqueia com HTTP `409` novo checkout para assinante `active` com mais de 7 dias restantes.
   - `state-sync`: preserva a sincronização em nuvem durante os 3 dias de carência para `past_due` (`subscriptionPeriodEnd + 3 dias`), alinhado à função SQL `has_active_pro` e ao domínio `entitlements.ts`.

3. **Smoke Test D-Zero em produção (R$ 19,90 PIX controlado + estorno):**
   - Com conta de teste autenticada via Clerk em `https://extratoestudos.com.br/app`, dispare um checkout Pro Mensal (`R$ 19,90`) em PIX e conclua o pagamento real.
   - Verifique no banco: registro em `billing_orders` com `status = 'PAID'`, `profiles.plan_tier = 'pro'`, `subscription_status = 'active'` e push/pull em `state-sync` respondendo HTTP `200`.
   - Teste que um segundo clique em checkout nessa conta retorna HTTP `409` enquanto houver mais de 7 dias no período.
   - Solicite ou processe o reembolso/estorno pelo fluxo administrativo (`refund-request` / AbacatePay) e confirme o retorno da conta para `free` (`canceled`).

## 8. Funil Orgânico (PostHog) & Indexação (Search Console / Bing) — Sprint 3

1. **Funil semanal de aquisição no PostHog:**
   - Crie o *Funnel* com 5 etapas ordenadas:
     1. `app_opened`
     2. `study_session_completed` *(acompanhar em paralelo mediana p50 de `secondsSinceFirstOpen` com meta `< 60s`)*
     3. `paywall_opened`
     4. `pro_trial_started`
     5. `pro_checkout_started`
   - Quebre o funil pelas propriedades anexadas pelo primeiro toque ([acquisition-context.ts](../src/domain/telemetry/acquisition-context.ts)): `entryOrigin` (`edital_page`, `edital_hub`, `guide_page`, `tool_page`, `landing`, `external`, `direct`), `entryPath`, `utmSource`, `editalId` e `featureKey`.

2. **Submissão e acompanhamento de indexação:**
   - Envie `https://extratoestudos.com.br/sitemap.xml` no **Google Search Console** e no **Bing Webmaster Tools** (que também abastece a busca do ChatGPT).
   - Priorize *Solicitar indexação* para a raiz (`/editais`, `/guias`, `/ferramentas`) e para os 7 hubs de carreira:
     - `/editais/policiais`
     - `/editais/tribunais`
     - `/editais/bancarios`
     - `/editais/fiscais`
     - `/editais/cnu`
     - `/editais/petroleo-energia`
     - `/editais/administrativo-legislativo`
