import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  emailStatusForEvent,
  escapeHtml,
  statusesBelow,
  verifySvixSignature,
} from '../../supabase/functions/_shared/resend-webhook-logic.ts';

const keyB64 = Buffer.from('segredo-de-teste-32-bytes-ok!!!!').toString('base64');
const secret = `whsec_${keyB64}`;
const now = 1_800_000_000;
const body = '{"type":"email.delivered","data":{"email_id":"m1"}}';
const sign = (id, ts, raw, key = keyB64) =>
  createHmac('sha256', Buffer.from(key, 'base64')).update(`${id}.${ts}.${raw}`).digest('base64');

const base = { secret, id: 'msg_1', timestamp: String(now), rawBody: body, nowSeconds: now };

test('verifySvixSignature aceita assinatura válida, inclusive entre várias (rotação)', async () => {
  const sig = sign('msg_1', now, body);
  assert.equal(await verifySvixSignature({ ...base, signature: `v1,${sig}` }), true);
  assert.equal(await verifySvixSignature({ ...base, signature: `v1,AAAA v1,${sig}` }), true);
});

test('verifySvixSignature recusa corpo alterado, segredo errado, replay e cabeçalhos ausentes', async () => {
  const sig = `v1,${sign('msg_1', now, body)}`;
  assert.equal(
    await verifySvixSignature({ ...base, signature: sig, rawBody: body.replace('m1', 'm2') }),
    false
  );
  const other = `whsec_${Buffer.from('outro-segredo').toString('base64')}`;
  assert.equal(await verifySvixSignature({ ...base, signature: sig, secret: other }), false);
  assert.equal(
    await verifySvixSignature({ ...base, signature: sig, nowSeconds: now + 301 }),
    false
  );
  assert.equal(await verifySvixSignature({ ...base, signature: sig, id: null }), false);
  assert.equal(await verifySvixSignature({ ...base, signature: null }), false);
  assert.equal(await verifySvixSignature({ ...base, signature: sig.replace('v1,', 'v2,') }), false);
  assert.equal(await verifySvixSignature({ ...base, signature: sig, secret: '' }), false);
});

test('status de e-mail só avança: delivered atrasado não desfaz opened', () => {
  assert.equal(emailStatusForEvent('email.opened'), 'opened');
  assert.equal(emailStatusForEvent('email.clicked'), null);
  assert.equal(emailStatusForEvent(undefined), null);
  assert.deepEqual(statusesBelow('delivered'), ['sent']);
  assert.ok(!statusesBelow('delivered').includes('opened'));
  assert.deepEqual(statusesBelow('complained'), ['sent', 'delivered', 'opened', 'bounced']);
});

test('escapeHtml neutraliza marcação no nome do usuário', () => {
  assert.equal(
    escapeHtml(`Olá, <a href="x">Ana</a> & 'Bia'`),
    'Olá, &lt;a href=&quot;x&quot;&gt;Ana&lt;/a&gt; &amp; &#39;Bia&#39;'
  );
});
