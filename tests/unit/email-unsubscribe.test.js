import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildUnsubscribeLinks,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from '../../supabase/functions/_shared/unsubscribe.ts';

const SECRET = 'segredo-de-teste';

test('descadastro: token assinado vale só para o mesmo perfil, lista e segredo', async () => {
  const token = await signUnsubscribeToken('perfil-1', 'engagement', SECRET);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await verifyUnsubscribeToken('perfil-1', 'engagement', token, SECRET), true);
  assert.equal(await verifyUnsubscribeToken('perfil-2', 'engagement', token, SECRET), false);
  assert.equal(await verifyUnsubscribeToken('perfil-1', 'digest', token, SECRET), false);
  assert.equal(await verifyUnsubscribeToken('perfil-1', 'engagement', token, 'outro'), false);
  assert.equal(await verifyUnsubscribeToken('perfil-1', 'engagement', null, SECRET), false);
  assert.equal(await verifyUnsubscribeToken('perfil-1', 'marketing', token, SECRET), false);
  assert.equal(await verifyUnsubscribeToken('perfil-1', 'engagement', token, ''), false);
});

test('descadastro: página com confirmação e cabeçalho de um clique', async () => {
  assert.equal(
    await buildUnsubscribeLinks('perfil-1', 'digest', '', 'https://x.supabase.co'),
    null
  );
  const links = await buildUnsubscribeLinks('perfil-1', 'digest', SECRET, 'https://x.supabase.co/');
  const token = await signUnsubscribeToken('perfil-1', 'digest', SECRET);
  assert.equal(
    links.pageUrl,
    `https://extratoestudos.com.br/descadastrar.html?u=perfil-1&l=digest&t=${token}`
  );
  assert.equal(
    links.headers['List-Unsubscribe'],
    `<https://x.supabase.co/functions/v1/email-unsubscribe?u=perfil-1&l=digest&t=${token}>`
  );
  assert.equal(links.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});
