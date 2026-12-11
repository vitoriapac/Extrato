import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMAIL_BATCH_SIZE,
  pixReminderStage,
  sendEmailBatches,
} from '../../supabase/functions/_shared/email-batch.ts';

const email = i => ({
  to: `a${i}@exemplo.com`,
  subject: 's',
  text: 't',
  html: 'h',
  idempotencyKey: `k${i}`,
  templateId: 'x',
  userId: `u${i}`,
});

function fakeDb(sentKeys = [], lookupError = null) {
  const rows = [];
  return {
    rows,
    from: () => ({
      select: () => ({
        in: (_column, keys) => ({
          neq: async () => ({
            data: keys
              .filter(key => sentKeys.includes(key))
              .map(idempotency_key => ({ idempotency_key })),
            error: lookupError,
          }),
        }),
      }),
      upsert: async batch => {
        rows.push(...batch);
        return { error: null };
      },
    }),
  };
}

const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
const run = (emails, adminClient, fetchImpl) =>
  sendEmailBatches({ apiKey: 'chave', emails, adminClient, fetchImpl, wait: async () => {} });

test('lembrete de PIX: o de 7 dias sai até 2 dias antes; o da véspera só na véspera', () => {
  assert.deepEqual([8, 7, 6, 2, 1, 0, -1].map(pixReminderStage), [null, 7, 7, 7, 1, null, null]);
});

test('lotes: pula quem já recebeu e chave repetida, registra cada e-mail', async () => {
  const db = fakeDb(['k0']);
  const sizes = [];
  const emails = Array.from({ length: EMAIL_BATCH_SIZE + 5 }, (_, i) => email(i));
  const result = await run([...emails, email(1)], db, async (_url, init) => {
    const list = JSON.parse(init.body);
    sizes.push(list.length);
    return reply(200, { data: list.map((_, i) => ({ id: `m${i}` })) });
  });
  assert.deepEqual(sizes, [EMAIL_BATCH_SIZE - 1, 5]);
  assert.deepEqual(result, { sent: EMAIL_BATCH_SIZE + 4, failed: 0 });
  assert.equal(db.rows.length, EMAIL_BATCH_SIZE + 4);
  assert.ok(db.rows.every(row => row.status === 'sent' && row.provider_message_id));
});

test('endereço inválido derruba só o próprio e-mail, não o lote', async () => {
  const db = fakeDb();
  const result = await run([email(1), email(2)], db, async (url, init) => {
    if (url.endsWith('/batch')) return reply(422, { message: 'inválido' });
    return JSON.parse(init.body).to[0] === 'a2@exemplo.com'
      ? reply(422, { message: 'inválido' })
      : reply(200, { id: 'm' });
  });
  assert.deepEqual(result, { sent: 1, failed: 1 });
  assert.deepEqual(
    db.rows.map(row => row.status),
    ['sent', 'failed']
  );
});

test('limite de envios: tenta de novo com a mesma chave; sem consulta de chaves, não envia', async () => {
  const keys = [];
  const result = await run([email(1)], fakeDb(), async (_url, init) => {
    keys.push(init.headers['Idempotency-Key']);
    return keys.length === 1 ? reply(429, {}) : reply(200, { data: [{ id: 'm' }] });
  });
  assert.deepEqual(result, { sent: 1, failed: 0 });
  assert.equal(keys[0], keys[1]);
  await assert.rejects(
    run([email(1)], fakeDb([], { message: 'banco fora' }), async () =>
      assert.fail('não devia enviar')
    ),
    /banco fora/
  );
});
