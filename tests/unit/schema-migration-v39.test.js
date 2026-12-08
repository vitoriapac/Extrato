import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateMigrator } from '../../src/state/migrations.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/state/schema.js';
import { normalizeExamBlueprint, normalizeExamProfiles } from '../../src/state/strategic.js';
import { validateBackupData } from '../../src/storage/backup-validator.js';

const { migrateState } = createStateMigrator({
  nowISO: () => '2026-11-30T15:00:00.000Z',
  todayISO: () => '2026-11-30',
  toLocalDate: value => String(value).slice(0, 10),
  errorCategoryKeys: ['naoSabia', 'chute', 'letraLei', 'jurisprudencia'],
});

const historical = () => ({
  weeklyCloseSnapshots: [{ id: 'wc-1', weekStart: '2026-11-01', adherencePct: 85 }],
  progressHistory: [{ id: 'p1', date: '2026-11-10' }],
  projectionSnapshots: [{ id: 'pr1', date: '2026-11-11' }],
});

function v37(tags) {
  return {
    schemaVersion: 37,
    subjects: [],
    examDate: '2027-03-10',
    examBlueprint: {
      examDate: '2027-03-10',
      targetScore: 70,
      masteryTarget: 80,
      activeExamTags: tags,
      configuredAt: '2026-10-01T10:00:00.000Z',
      subjects: [],
      cutoff: { score: 60, maxScore: 100 },
    },
    ...historical(),
  };
}

test('schema atual inclui v39', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 39);
});

test('v37 com tags vira um perfil por tag, o primeiro principal', () => {
  const out = migrateState(v37(['bb-escriturario', 'caixa-tbn']));
  assert.equal(out.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(
    out.examProfiles.map(p => [p.id, p.name, p.interest, p.status]),
    [
      ['bb-escriturario', 'Banco do Brasil — Escriturário', 'principal', 'ativa'],
      ['caixa-tbn', 'Caixa — TBN', 'normal', 'ativa'],
    ]
  );
  for (const p of out.examProfiles) {
    assert.equal(p.examDate, '2027-03-10');
    assert.equal(p.targetScore, 70);
    assert.ok(p.cutoff);
    assert.equal('activeExamTags' in p, false);
  }
  assert.equal(out.examFocusId, 'bb-escriturario');
});

test('v37 sem tags gera um perfil "Minha prova" com id determinístico', () => {
  const a = migrateState(v37([]));
  const b = migrateState(v37([]));
  assert.equal(a.examProfiles.length, 1);
  const [p] = a.examProfiles;
  assert.equal(p.name, 'Minha prova');
  assert.equal(p.interest, 'principal');
  assert.equal(p.allContent, true);
  assert.match(p.id, /^exam-/);
  assert.equal(p.id, b.examProfiles[0].id);
  assert.equal(a.examFocusId, p.id);
});

test('histórico fica idêntico à entrada', () => {
  const out = migrateState(v37(['caixa-tbn']));
  const h = historical();
  assert.deepEqual(out.weeklyCloseSnapshots, h.weeklyCloseSnapshots);
  assert.deepEqual(out.progressHistory, h.progressHistory);
  assert.deepEqual(out.projectionSnapshots, h.projectionSnapshots);
});

test('normalizeExamBlueprint aceita tags extras só quando permitidas', () => {
  assert.deepEqual(
    normalizeExamBlueprint({ activeExamTags: ['exam-x'] }, '', ['exam-x']).activeExamTags,
    ['exam-x']
  );
  assert.deepEqual(normalizeExamBlueprint({ activeExamTags: ['exam-x'] }).activeExamTags, []);
});

test('normalizeExamProfiles aplica padrões, descarta inválidos e duplicados', () => {
  const out = normalizeExamProfiles([
    { id: 'a', name: 'A', examDate: '', interest: 'xx', status: 'yy' },
    { id: 'a', name: 'dup' },
    { name: 'sem id' },
    null,
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].examDate, null);
  assert.equal(out[0].interest, 'normal');
  assert.equal(out[0].status, 'ativa');
  assert.deepEqual(normalizeExamProfiles('x'), []);
});

test('validador de backup exige examProfiles como lista quando presente', () => {
  const bad = validateBackupData({ schemaVersion: 39, subjects: [], examProfiles: 'x' });
  assert.equal(bad.valid, false);
  assert.match(bad.message, /examProfiles/);
  for (const extra of [{ examProfiles: [] }, {}]) {
    /** @type {any} */
    const r = validateBackupData({ schemaVersion: 39, subjects: [], ...extra });
    assert.doesNotMatch(String(r.message), /examProfiles/);
  }
});
