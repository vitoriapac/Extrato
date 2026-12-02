import assert from 'node:assert/strict';
import test from 'node:test';
import { sendTransactionalEmail } from '../../supabase/functions/_shared/resend-mailer.ts';

test('sendTransactionalEmail envia Idempotency-Key e registra em email_logs', async () => {
  const fetchCalls = [];
  const loggedRows = [];

  const result = await sendTransactionalEmail({
    apiKey: 're_test_123',
    to: 'marina@exemplo.com',
    subject: 'Recibo Pro',
    text: 'Texto plano',
    html: '<p>Texto HTML</p>',
    idempotencyKey: 'pro-receipt-ord_1',
    templateId: 'pro_activated_receipt',
    userId: 'usr_1',
    adminClient: {
      from: table => ({
        insert: async row => {
          loggedRows.push({ table, row });
          return { error: null };
        },
      }),
    },
    fetchImpl: async (url, init) => {
      fetchCalls.push({ url, init });
      return new Response(JSON.stringify({ id: 'msg_resend_99' }), { status: 200 });
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.messageId, 'msg_resend_99');
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].init.headers['Idempotency-Key'], 'pro-receipt-ord_1');
  assert.equal(loggedRows.length, 1);
  assert.equal(loggedRows[0].table, 'email_logs');
  assert.equal(loggedRows[0].row.status, 'sent');
  assert.equal(loggedRows[0].row.provider_message_id, 'msg_resend_99');
});

test('sendTransactionalEmail registra falha quando API retorna erro', async () => {
  const loggedRows = [];
  const result = await sendTransactionalEmail({
    apiKey: 're_test_123',
    to: 'marina@exemplo.com',
    subject: 'Teste',
    text: 'Texto',
    html: '<p>Texto</p>',
    idempotencyKey: 'err-key-1',
    templateId: 'welcome_onboarding',
    adminClient: {
      from: () => ({
        insert: async row => {
          loggedRows.push(row);
          return { error: null };
        },
      }),
    },
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Invalid domain' }), { status: 422 }),
  });

  assert.equal(result.ok, false);
  assert.equal(result.error, 'Invalid domain');
  assert.equal(loggedRows[0].status, 'failed');
  assert.equal(loggedRows[0].error_message, 'Invalid domain');
});
