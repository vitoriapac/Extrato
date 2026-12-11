#!/usr/bin/env node
/**
 * Teste ponta a ponta do fluxo de dinheiro no STAGING (docs/OPERACAO-SAAS.md):
 * usuário Clerk de teste → checkout (AbacatePay em modo dev) → webhook checkout.completed simulado →
 * Pro ativo → sync push/pull → checkout.refunded → Free → exclusão da conta.
 *
 * Env: STAGING_SUPABASE_URL, STAGING_SUPABASE_ANON_KEY, STAGING_CLERK_SECRET_KEY (sk_test_…),
 *      STAGING_ABACATEPAY_WEBHOOK_SECRET.
 * Recusa rodar contra o projeto de produção ou com chave live do Clerk.
 */

const PRODUCTION_PROJECT_REF = 'fdpjoixkwnewwmnmjcdg';
const env = name => {
  const value = process.env[name];
  if (!value) throw new Error(`falta a variável ${name}`);
  return value;
};

const supabaseUrl = env('STAGING_SUPABASE_URL').replace(/\/+$/, '');
const anonKey = env('STAGING_SUPABASE_ANON_KEY');
const clerkSecret = env('STAGING_CLERK_SECRET_KEY');
const webhookSecret = env('STAGING_ABACATEPAY_WEBHOOK_SECRET');
if (supabaseUrl.includes(PRODUCTION_PROJECT_REF))
  throw new Error('recusado: URL do projeto de produção');
if (!clerkSecret.startsWith('sk_test_'))
  throw new Error('recusado: use a chave da instância de desenvolvimento do Clerk');

const fnUrl = path => `${supabaseUrl}/functions/v1/${path}`;

async function clerk(method, path, body) {
  const res = await fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${clerkSecret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      `Clerk ${method} ${path}: HTTP ${res.status} ${JSON.stringify(json).slice(0, 300)}`
    );
  return json;
}

let sessionId = '';
// O token de sessão do Clerk vive ~60 s: pede um novo a cada chamada.
const token = async () => (await clerk('POST', `/sessions/${sessionId}/tokens`)).jwt;

async function callFn(method, path, body) {
  const res = await fetch(fnUrl(path), {
    method,
    headers: {
      Authorization: `Bearer ${await token()}`,
      apikey: anonKey,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function webhook(event, billingId, cents) {
  const res = await fetch(fnUrl('abacatepay-webhook'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': webhookSecret },
    body: JSON.stringify({
      event,
      data: {
        checkout: { id: billingId, amount: cents, paidAmount: cents, platformFee: 0 },
        payerInformation: { method: 'PIX' },
      },
    }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

function check(step, ok, detail) {
  if (!ok) throw new Error(`${step}: ${JSON.stringify(detail).slice(0, 400)}`);
  console.log(`ok  ${step}`);
}

let userId = '';
let deleted = false;
try {
  const user = await clerk('POST', '/users', {
    email_address: [`extrato-smoke+clerk_test-${Date.now()}@example.com`],
    skip_password_requirement: true,
  });
  userId = user.id;
  sessionId = (await clerk('POST', '/sessions', { user_id: userId })).id;
  check('usuário de teste no Clerk', Boolean(sessionId), user.id);

  const free = await callFn('GET', 'state-sync/version');
  check('Free não sincroniza (403)', free.status === 403, free);

  const checkout = await callFn('POST', 'abacatepay-checkout', {
    planId: 'pro_monthly',
    paymentMethod: 'pix',
  });
  check('checkout criado', checkout.status === 200 && checkout.body.billingId, checkout);
  const billingId = checkout.body.billingId;

  const wrongAmount = await webhook('checkout.completed', billingId, 1);
  check('webhook com valor errado é ignorado', wrongAmount.body.ignored === true, wrongAmount);

  const paid = await webhook('checkout.completed', billingId, 1990);
  check('webhook de pagamento aceito', paid.status === 200 && !paid.body.ignored, paid);

  const replay = await webhook('checkout.completed', billingId, 1990);
  check('webhook repetido é idempotente', replay.status === 200, replay);

  const push = await callFn('POST', 'state-sync/push', {
    stateJson: { schemaVersion: 1, smoke: true },
  });
  check('Pro sincroniza (push)', push.status === 200, push);
  const pull = await callFn('GET', 'state-sync/pull');
  check(
    'Pro sincroniza (pull)',
    pull.status === 200 && JSON.stringify(pull.body).includes('smoke'),
    pull
  );

  const refund = await webhook('checkout.refunded', billingId, 1990);
  check('reembolso aceito', refund.status === 200, refund);
  const afterRefund = await callFn('GET', 'state-sync/version');
  check('reembolso volta para Free (403)', afterRefund.status === 403, afterRefund);

  const del = await callFn('POST', 'account-delete', { confirm: true });
  check('conta excluída', del.status === 200, del);
  deleted = true;
  console.log('Fluxo de dinheiro no staging: tudo certo.');
} catch (err) {
  console.error(`FALHOU ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
} finally {
  if (userId && !deleted) await clerk('DELETE', `/users/${userId}`).catch(() => undefined);
}
