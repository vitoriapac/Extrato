import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateMigrator } from '../../src/state/migrations.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/state/schema.js';
import { createDefaultState } from '../../src/state/defaults.js';
import { validateBackupData } from '../../src/storage/backup-validator.js';

const { migrateState } = createStateMigrator({
  nowISO: () => '2026-11-30T15:00:00.000Z',
  todayISO: () => '2026-11-30',
  toLocalDate: value => String(value).slice(0, 10),
  errorCategoryKeys: ['naoSabia', 'chute', 'letraLei', 'jurisprudencia'],
});

test('migração v1 e v37 para v38+ inicializa archivedExamCycles e campos de tempo do simulado', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 38);

  const frozenWeekly = [{ id: 'wc-1', weekStart: '2026-11-01', adherencePct: 85 }];
  const v37 = {
    ...createDefaultState(),
    schemaVersion: 37,
    simulados: [
      {
        id: 'sim-1',
        nome: 'Simulado 1',
        date: '2026-11-22',
        correct: 40,
        total: 60,
        breakdown: [{ id: 'b1', subjectId: 's1', correct: 8, total: 10 }],
      },
    ],
    weeklyCloseSnapshots: structuredClone(frozenWeekly),
  };
  delete v37.archivedExamCycles;

  const migrated = migrateState(v37);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(migrated.archivedExamCycles, []);
  assert.equal(migrated.simulados[0].blockOrder, null);
  assert.equal(migrated.simulados[0].timeShortageId, null);
  assert.equal(migrated.simulados[0].blankByTimeCount, null);
  assert.deepEqual(migrated.weeklyCloseSnapshots, frozenWeekly);

  const fromV1 = migrateState({
    subjects: [{ name: 'Português', topics: [{ name: 'Crase' }] }],
  });
  assert.equal(fromV1.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(fromV1.archivedExamCycles, []);
});

test('validateBackupData aceita backup v38 com archivedExamCycles e estratégia de tempo', () => {
  const state = createDefaultState();
  state.archivedExamCycles = [
    {
      id: 'cycle-1',
      examDate: '2026-11-15',
      archivedAt: '2026-11-30',
      banca: 'FGV',
      scoring: 'padrao',
      activeExamTags: ['rfb'],
      total: 100,
      correct: 72,
      wrong: 28,
      estimate: 72,
      cutoff: 68,
      targetScore: 75,
      projectedRange: { date: '2026-11-10', low: 68, central: 71, high: 74 },
      readinessAtClose: 76,
      historicalExamId: null,
      breakdown: [],
      appeals: [],
    },
  ];
  state.simulados = [
    {
      id: 'sim-1',
      nome: 'Simulado P1+P2',
      date: '2026-11-20',
      correct: 50,
      total: 80,
      breakdown: [],
      blockOrder: ['P2', 'P1'],
      timeShortageId: 'P1',
      blankByTimeCount: 6,
    },
  ];

  const result = validateBackupData(state, {
    migrateState,
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  });
  assert.equal(result.valid, true);
});
