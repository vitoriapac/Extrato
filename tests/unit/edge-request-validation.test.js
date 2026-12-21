import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorsHeaders, parseAllowedOrigins } from '../../supabase/functions/_shared/cors.ts';
import { parsePushBody } from '../../supabase/functions/_shared/request-validation.ts';

const NOW = new Date('2026-11-07T12:00:00.000Z');

test('CORS: só ecoa origem da lista, sempre com Vary', () => {
  const allowed = parseAllowedOrigins(' https://a.com/ , https://b.com ,');
  assert.deepEqual(allowed, ['https://a.com', 'https://b.com']);
  const ok = buildCorsHeaders('https://a.com', allowed, 'POST', 'content-type');
  assert.equal(ok['Access-Control-Allow-Origin'], 'https://a.com');
  assert.equal(ok.Vary, 'Origin');
  for (const origin of ['https://evil.com', null]) {
    const h = buildCorsHeaders(origin, allowed, 'POST', 'content-type');
    assert.equal('Access-Control-Allow-Origin' in h, false);
    assert.equal(h.Vary, 'Origin');
  }
  assert.equal(
    'Access-Control-Allow-Origin' in
      buildCorsHeaders('https://a.com', parseAllowedOrigins(undefined), 'POST', 'x'),
    false
  );
});

test('push: caso feliz e defaults', () => {
  const r = parsePushBody({ stateJson: { schemaVersion: 3, a: [1] } }, NOW);
  assert.ok(!('error' in r));
  assert.equal(r.schemaVersion, 3);
  assert.equal(r.clientUpdatedAt, NOW.toISOString());
  const r2 = parsePushBody(
    { stateJson: { a: 1 }, schemaVersion: 2, clientUpdatedAt: '2026-11-07T10:00:00Z' },
    NOW
  );
  assert.ok(!('error' in r2));
  assert.equal(r2.clientUpdatedAt, '2026-11-07T10:00:00.000Z');
  const r3 = parsePushBody({ stateJson: {} }, NOW);
  assert.ok(!('error' in r3));
  assert.equal(r3.schemaVersion, 1);
});

test('push: baseServerUpdatedAt é opcional, preserva microssegundos e rejeita lixo', () => {
  assert.equal(parsePushBody({ stateJson: {} }, NOW).baseServerUpdatedAt, null);
  const base = '2026-11-07T10:00:00.123456+00:00';
  assert.equal(
    parsePushBody({ stateJson: {}, baseServerUpdatedAt: base }, NOW).baseServerUpdatedAt,
    base
  );
  for (const bad of ['ontem', 123, '2026-11-07']) {
    assert.ok(
      'error' in parsePushBody({ stateJson: {}, baseServerUpdatedAt: bad }, NOW),
      String(bad)
    );
  }
});

test('push: rejeita forma inválida', () => {
  const bad = [
    null,
    {},
    { stateJson: 'x' },
    { stateJson: [] },
    { stateJson: {}, schemaVersion: 0 },
    { stateJson: {}, schemaVersion: 1001 },
    { stateJson: {}, schemaVersion: 1.5 },
    { stateJson: {}, schemaVersion: '2' },
    { stateJson: {}, clientUpdatedAt: 'ontem' },
    { stateJson: {}, clientUpdatedAt: 123 },
    { stateJson: {}, clientUpdatedAt: '2026-13-45T00:00:00Z' },
    JSON.parse('{"stateJson":{"__proto__":{"x":1}}}'),
    JSON.parse('{"stateJson":{"a":[{"constructor":1}]}}'),
  ];
  for (const b of bad) assert.ok('error' in parsePushBody(b, NOW), JSON.stringify(b));
  let deep = {};
  for (let i = 0; i < 100; i++) deep = { d: deep };
  assert.ok('error' in parsePushBody({ stateJson: deep }, NOW));
});

test('buildWeeklyDigest formata horas, acerto e semana sem questões', async () => {
  const { buildWeeklyDigest } = await import('../../supabase/functions/_shared/weekly-digest.ts');
  const full = buildWeeklyDigest('Ana', {
    periodLabel: '23/11 a 29/11',
    totalMinutes: 135,
    questionsTotal: 40,
    questionsCorrect: 30,
    sessionsCount: 5,
    activeDaysCount: 4,
  });
  assert.equal(full.subject, 'Seu Extrato da Semana (23/11 a 29/11): 2h15 estudadas');
  assert.match(full.text, /Questões: 40 \(75% de acerto\)/);
  assert.match(full.text, /desligue o resumo semanal/);

  const empty = buildWeeklyDigest(null, { totalMinutes: 'x' });
  assert.match(empty.text, /^Olá, Estudante\./);
  assert.match(empty.text, /Nenhuma questão registrada/);
  assert.match(empty.subject, /0h00/);
});

test('AbacatePay v2: cria o produto do plano uma vez e monta o checkout só PIX', async () => {
  const { createProCheckout, resetProductCache } =
    await import('../../supabase/functions/_shared/abacatepay-v2.ts');
  resetProductCache();
  const calls = [];
  const reply = data =>
    new Response(JSON.stringify({ data, success: true, error: null }), { status: 200 });
  const fetchImpl = async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method || 'GET',
      body: init.body ? JSON.parse(init.body) : null,
      auth: init.headers?.Authorization,
    });
    if (String(url).includes('/products/list')) return reply([]);
    if (String(url).endsWith('/products/create'))
      return reply({ id: 'prod_m', price: 1990, status: 'ACTIVE' });
    if (String(url).endsWith('/checkouts/create'))
      return reply({ id: 'bill_1', url: 'https://app.abacatepay.com/pay/bill_1' });
    throw new Error('inesperado ' + url);
  };
  const args = {
    apiKey: 'abc_k',
    planKey: 'pro_monthly',
    paymentMethod: 'pix',
    installments: 1,
    appBaseUrl: 'https://x.br/app',
    metadata: { userId: 'u1' },
    fetchImpl,
  };

  assert.deepEqual(await createProCheckout(args), {
    id: 'bill_1',
    url: 'https://app.abacatepay.com/pay/bill_1',
  });
  assert.ok(
    calls.every(
      c => c.url.startsWith('https://api.abacatepay.com/v2/') && c.auth === 'Bearer abc_k'
    )
  );
  assert.deepEqual(calls[1].body, {
    externalId: 'extrato_pro_monthly',
    name: 'Extrato de Estudos Pro — Mensal (31 dias)',
    price: 1990,
    currency: 'BRL',
  });
  const checkout = calls[2].body;
  assert.deepEqual(checkout.items, [{ id: 'prod_m', quantity: 1 }]);
  assert.deepEqual(checkout.methods, ['PIX']);
  assert.equal(checkout.card, undefined);
  assert.equal(
    checkout.completionUrl,
    'https://x.br/app?checkout=success&plan=pro_monthly&method=pix'
  );

  // Segunda compra reaproveita o produto (sem listar nem criar de novo).
  await createProCheckout(args);
  assert.equal(calls.length, 4);
  assert.ok(calls[3].url.endsWith('/checkouts/create'));
});

test('AbacatePay v2: recusa produto existente com preço diferente do catálogo', async () => {
  const { resolveProductId, resetProductCache } =
    await import('../../supabase/functions/_shared/abacatepay-v2.ts');
  resetProductCache();
  const fetchImpl = async () =>
    new Response(
      JSON.stringify({ data: [{ id: 'prod_a', price: 100, status: 'ACTIVE' }], success: true }),
      { status: 200 }
    );
  await assert.rejects(resolveProductId('pro_annual', 'k', fetchImpl), /preço 100, esperado 17880/);
});

test('alerta de operação: uma chave por função, status e hora; detalhe truncado', async () => {
  const { buildOpsAlert } = await import('../../supabase/functions/_shared/ops-alert.ts');
  const a = buildOpsAlert({ fn: 'state-sync', status: 500, detail: 'x'.repeat(900), now: NOW });
  assert.equal(a.key, 'ops-state-sync-500-2026-11-07T12');
  assert.ok(a.subject.endsWith('state-sync (HTTP 500)'));
  assert.ok(a.text.includes('x'.repeat(500)) && !a.text.includes('x'.repeat(501)));
  const later = buildOpsAlert({
    fn: 'state-sync',
    status: 500,
    detail: '',
    now: new Date('2026-11-07T12:59:00Z'),
  });
  assert.equal(later.key, a.key);
  assert.ok(!later.text.includes('Detalhe'));
});

test('aviso de fim do teste grátis: D-2 e último dia, com preço e garantia de dados', async () => {
  const { buildTrialEndingEmail } =
    await import('../../supabase/functions/_shared/weekly-digest.ts');
  const d2 = buildTrialEndingEmail('Ana', 2, '12/12/2026');
  assert.equal(d2.subject, 'Seu teste do Extrato Pro termina em 2 dias');
  assert.ok(
    d2.text.includes('Olá, Ana.') && d2.text.includes('12/12/2026') && d2.text.includes('R$ 19,90')
  );
  const d0 = buildTrialEndingEmail(null, 1, '12/12/2026');
  assert.equal(d0.subject, 'Seu teste do Extrato Pro termina hoje');
  assert.ok(
    d0.text.startsWith('Olá, Estudante.') && d0.text.includes('dados continuam no aparelho')
  );
});

test('retenção: aviso a 7 dias sem estudo e a 30 dias da prova, uma vez por data', async () => {
  const { retentionNudges, buildRetentionEmail } =
    await import('../../supabase/functions/_shared/weekly-digest.ts');
  const today = '2026-12-10';
  assert.deepEqual(retentionNudges('p1', { lastStudyOn: '2026-12-05' }, today), []);
  const inactive = retentionNudges('p1', { lastStudyOn: '2026-12-03' }, today);
  assert.deepEqual(
    inactive.map(n => n.key),
    ['reactivation-7d-p1-2026-12-03']
  );
  assert.deepEqual(retentionNudges('p1', { lastStudyOn: '2026-11-20' }, today), []);
  const exam = retentionNudges('p1', { examDate: '2027-01-09', lastStudyOn: 'lixo' }, today);
  assert.deepEqual(
    exam.map(n => [n.kind, n.key, n.days]),
    [['exam_30d', 'exam-30d-p1-2027-01-09', 30]]
  );
  assert.deepEqual(retentionNudges('p1', { examDate: '2027-02-09' }, today), []);
  const email = buildRetentionEmail(null, exam[0]);
  assert.match(email.subject, /30 dias/);
  assert.match(email.text, /09\/01\/2027/);
  assert.match(email.text, /E-mails de acompanhamento/);
  const withLink = buildRetentionEmail(
    null,
    exam[0],
    'https://extratoestudos.com.br/descadastrar.html?u=p1&l=engagement&t=x'
  );
  assert.match(
    withLink.text,
    /Descadastrar: https:\/\/extratoestudos\.com\.br\/descadastrar\.html/
  );
  assert.match(withLink.html, /Descadastrar destes e-mails/);
  assert.match(buildRetentionEmail('Ana', inactive[0]).text, /há 7 dias/);
});

test('replacementRisk: aparelho vazio ou com menos da metade dos tópicos precisa de confirmação', async () => {
  const { replacementRisk } =
    await import('../../supabase/functions/_shared/request-validation.ts');
  const subject = n => ({
    id: `s${n}`,
    topics: Array.from({ length: 10 }, (_, i) => ({ id: `t${n}-${i}` })),
  });
  const cloud = { subjects: [subject(1), subject(2), subject(3), subject(4)] };
  assert.equal(replacementRisk(cloud, { subjects: [] })?.remote.topics, 40);
  assert.ok(replacementRisk(cloud, { subjects: [subject(1)] }), '10 de 40 tópicos');
  assert.equal(replacementRisk(cloud, { subjects: [subject(1), subject(2), subject(3)] }), null);
  assert.equal(
    replacementRisk({ subjects: [] }, { subjects: [] }),
    null,
    'nuvem vazia não tem o que proteger'
  );
  assert.equal(
    replacementRisk({ encrypted: true }, { subjects: [] }),
    null,
    'estado cifrado não é lido'
  );
  assert.equal(replacementRisk(null, { subjects: [] }), null);
});

test('replacementRiskFromSummary e ALLOWED_FLASHCARD_IMAGE_MIMES cobrem summary pré-calculado e mídia E2EE', async () => {
  const { replacementRiskFromSummary, ALLOWED_FLASHCARD_IMAGE_MIMES } =
    await import('../../supabase/functions/_shared/request-validation.ts');
  assert.equal(ALLOWED_FLASHCARD_IMAGE_MIMES.has('application/octet-stream'), true);
  assert.equal(
    replacementRiskFromSummary(
      { subjects: 4, topics: 40, sessions: 5, questions: 20 },
      { subjects: [] }
    )?.remote.topics,
    40
  );
  assert.equal(replacementRiskFromSummary(null, { subjects: [] }), null);
});
