# Operação do SaaS: staging, publicação, alertas e backup

Roteiro da Fase 1 do [PLANO-EVOLUCAO-SAAS.md](PLANO-EVOLUCAO-SAAS.md). Produção é o projeto Supabase `fdpjoixkwnewwmnmjcdg`, a instância de produção do Clerk e a conta real da AbacatePay.

## 1. Staging (item 1.2)

O staging tem três peças, todas gratuitas:

- um segundo projeto Supabase;
- a instância de desenvolvimento do Clerk;
- a chave do modo de testes (dev mode) da AbacatePay.

### Criar uma vez

1. **Supabase:** crie o projeto `extrato-staging` (plano Free, região São Paulo) e anote o *project ref*, a URL e a chave publicável.
2. **Migrações e funções**, a partir da raiz do repositório:
   ```powershell
   npx supabase link --project-ref <ref-do-staging>
   npx supabase db push
   npx supabase functions deploy
   npx supabase link --project-ref fdpjoixkwnewwmnmjcdg
   ```
   O último comando volta o link para produção. Sem ele, o próximo `db push` cai no staging.
3. **Clerk:** use a instância *Development* do mesmo app. Repita a personalização do token de sessão (`"email": "{{user.primary_email_address}}"`) e ligue o Google.
4. **AbacatePay:** ative o dev mode e crie uma chave de API e um webhook apontando para `https://<ref-do-staging>.supabase.co/functions/v1/abacatepay-webhook`.
5. **Segredos das funções no staging** (Supabase > Edge Functions > Secrets):
   - `ABACATEPAY_API_KEY`: a chave do dev mode.
   - `ABACATEPAY_WEBHOOK_SECRET`
   - `APP_BASE_URL`: a URL do preview do Cloudflare, terminada em `/app`.
   - `CLERK_SECRET_KEY` (`sk_test_…`). Em Authentication > Third-party Auth, adicione também o Clerk de desenvolvimento, para o banco aceitar os tokens dele.
   - `RESEND_API_KEY` e `OPS_ALERT_EMAIL`, se quiser testar e-mails.
   - `CRON_SECRET`
   - `ALLOWED_ORIGINS`, com a origem do preview.
6. **Site:** preencha `STAGING_CONFIG` em [saas-public-config.ts](../src/config/saas-public-config.ts) com a URL, a chave publicável, a `adminApiUrl` e a `pk_test_…` do Clerk. Assim, qualquer host fora de `extratoestudos.com.br` passa a usar o staging: os previews do Cloudflare e o `localhost`. O domínio próprio continua em produção.
7. **GitHub** (Settings > Secrets and variables > Actions): crie
   - `STAGING_SUPABASE_URL`
   - `STAGING_SUPABASE_ANON_KEY`
   - `STAGING_CLERK_SECRET_KEY`
   - `STAGING_ABACATEPAY_WEBHOOK_SECRET`

### Rotina de mudança no banco

Primeiro no staging (`link` + `db push` + o teste da seção 2), depois em produção. Não há mais ensaio direto no banco de produção.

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

- O workflow [promote-production.yml](../.github/workflows/promote-production.yml) roda depois que o CI passa num push na `main`. Se os segredos de staging existirem, ele roda antes o teste da seção 2. Depois, avança o branch `production` (só fast-forward).
- **Configurar uma vez:**
  1. No Cloudflare, abra Workers & Pages > o worker do site > Settings > Builds.
  2. Troque o *production branch* de `main` para `production`.
  3. Deixe os builds de outros branches ligados.

  Pushes na `main` passam a gerar só um preview, que é o site de staging. O domínio próprio só muda quando `production` avança.
- **Publicar à mão**, por exemplo depois de corrigir um teste instável: Actions > Promote to production > Run workflow, a partir da `main`.
- **Voltar uma versão:** no Cloudflare, abra Deployments e use *Rollback* na versão anterior. Isso não mexe no Git.

## 4. Alertas (item 1.3)

- **Edge Functions:** todas usam `serveWithAlerts` ([ops-alert.ts](../supabase/functions/_shared/ops-alert.ts)). Qualquer resposta 5xx ou exceção não tratada envia um e-mail pelo Resend para o segredo `OPS_ALERT_EMAIL`, no máximo um por função, status e hora. Sem o segredo, nada é enviado.
- **Cron:** e-mails que o Resend recusou geram um alerta ao fim da execução.
- **Navegador:** erros de JavaScript não tratados vão ao PostHog como `client_error`. Eles saem só com consentimento de telemetria, no máximo 5 por página, sem dados de estudo (só a mensagem truncada e o arquivo). Para ser avisado, crie no PostHog um alerta de tendência sobre esse evento.
- **Não coberto ainda:**
  - Cron que deixou de rodar. Para conferir: `select * from cron.job_run_details order by start_time desc limit 20;`
  - Picos de 401 no `state-sync`, que não são 5xx.
- **Para testar:** no staging, apague o segredo `ABACATEPAY_API_KEY` e tente um checkout. A função responde 500 e o e-mail deve chegar em poucos segundos. Depois, recoloque o segredo.

## 5. Backup e restauração (item 1.4)

- **Hoje (plano Free):** o Supabase não oferece backup para baixar. O backup é manual, um dump lógico:
  ```powershell
  npx supabase db dump --linked -f backup-schema.sql
  npx supabase db dump --linked --data-only -f backup-dados.sql
  ```
  Guarde os arquivos fora do repositório, criptografados: eles têm dados pessoais. Faça antes de cada migração arriscada e uma vez por semana.
- **Quando houver clientes pagantes:**
  1. Passe para o plano Pro, que tem backup diário por 7 dias.
  2. Ative o PITR (Database > Backups > Point in time), que permite restaurar até um minuto específico.
  3. Registre aqui a data em que foi ativado.
- **Ensaio de restauração** (fazer uma vez e registrar abaixo):
  1. Gere os dois dumps de produção.
  2. No staging limpo (`npx supabase db reset --linked`, **com o link no staging**), rode:
     ```powershell
     psql "<connection string do staging>" -f backup-schema.sql
     psql "<connection string do staging>" -f backup-dados.sql
     ```
  3. Compare as contagens dos dois lados: `select count(*) from profiles;`, `billing_orders` e `user_study_states`.
  4. Rode o teste da seção 2 contra o staging restaurado.
- **Registro dos ensaios:**

  | Data | Quem | Resultado |
  |---|---|---|
  | — | — | ainda não executado |
