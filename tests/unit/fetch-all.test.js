import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAll, PAGE_SIZE } from '../../supabase/functions/_shared/fetch-all.ts';

const table = Array.from({ length: PAGE_SIZE * 2 + 5 }, (_, i) => i);

test('fetchAll: junta todas as páginas além do teto de 1.000 linhas', async () => {
  const calls = [];
  const rows = await fetchAll(async (from, to) => {
    calls.push([from, to]);
    return { data: table.slice(from, to + 1), error: null };
  });
  assert.equal(rows.length, table.length);
  assert.deepEqual(calls.at(-1), [PAGE_SIZE * 2, PAGE_SIZE * 3 - 1]);
});

test('fetchAll: página exatamente cheia pede mais uma e para no vazio', async () => {
  let calls = 0;
  const rows = await fetchAll(async from => {
    calls++;
    return { data: from === 0 ? table.slice(0, PAGE_SIZE) : [], error: null };
  });
  assert.equal(rows.length, PAGE_SIZE);
  assert.equal(calls, 2);
});

test('fetchAll: erro do banco não vira lista vazia', async () => {
  await assert.rejects(
    fetchAll(async () => ({ data: null, error: { message: 'boom' } })),
    /boom/
  );
});
