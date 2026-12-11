import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateMigrator } from '../../src/state/migrations.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/state/schema.js';

const { migrateState } = createStateMigrator({
  nowISO: () => '2026-10-27T12:00:00.000Z',
  todayISO: () => '2026-10-27',
  toLocalDate: value => String(value).slice(0, 10),
  errorCategoryKeys: ['naoSabia', 'chute'],
});

test('createStateMigrator — estado v1 chega à versão atual com vínculos por id', () => {
  const migrated = migrateState({
    subjects: [{ name: 'Direito', topics: [{ name: 'Prazos', completedAt: '2026-01-10' }] }],
    questoes: [{ subject: 'Direito', errorBreakdown: { chute: '2.7', outra: 5 } }],
    reviewAgenda: [{ subject: 'Direito', tipo: 'Revisão 30d' }],
    metas: { horasDiarias: 3 },
  });
  const subject = migrated.subjects[0];
  const topic = subject.topics[0];

  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.questoes[0].subjectId, subject.id);
  assert.deepEqual(migrated.questoes[0].errorBreakdown, { naoSabia: 0, chute: 2 });
  assert.equal(migrated.reviewAgenda[0].baseIntervalDays, 30);
  assert.equal(migrated.metas.horasPorDia['0'], 3);
  const completed = /** @type {any[]} */ (migrated.topicHistory).find(
    event => event.type === 'topic_completed'
  );
  assert.equal(completed.topicId, topic.id);
  assert.equal(completed.localDate, '2026-01-10');
});

test('migração v28 → v29 dá cor às disciplinas sem cor e preserva as válidas', () => {
  const migrated = migrateState({
    schemaVersion: 28,
    subjects: [
      { id: 'a', name: 'A', topics: [] },
      { id: 'b', name: 'B', topics: [], color: 1 },
      { id: 'c', name: 'C', topics: [], color: 42 },
      { id: 'd', name: 'D', topics: [] },
    ],
  });
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(
    migrated.subjects.map(subject => subject.color),
    [2, 1, 3, 4]
  );
});

test('migração v29 → v30 registra que backup antigo nunca exportou arquivo (F7)', () => {
  const migrated = migrateState({
    schemaVersion: 29,
    subjects: [],
    lastBackupAt: '2026-10-01T10:00:00.000Z',
  });
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.lastExportAt, null);
  assert.equal(migrated.lastBackupAt, '2026-10-01T10:00:00.000Z');
  const kept = migrateState({
    schemaVersion: 29,
    subjects: [],
    lastExportAt: '2026-10-20T10:00:00.000Z',
  });
  assert.equal(kept.lastExportAt, '2026-10-20T10:00:00.000Z');
  // A v1 backup walks every migration and still ends with the field.
  assert.equal(migrateState({ subjects: [] }).lastExportAt, null);
});

test('migração v31 → v32 normaliza kind nos itens legados de calendar sem alterar datas', () => {
  const migrated = migrateState({
    schemaVersion: 31,
    subjects: [],
    calendar: [
      { id: 'c1', date: '2026-11-17', status: 'Não iniciado', reviewType: '—' },
      { id: 'c2', date: '2026-11-18', status: 'Revisão', reviewType: 'Revisão rápida' },
      { id: 'c3', date: '2026-11-19', status: 'Não iniciado', kind: 'essay', title: 'Redação' },
    ],
  });
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.calendar[0].kind, 'task');
  assert.equal(migrated.calendar[1].kind, 'manual_review');
  assert.equal(migrated.calendar[2].kind, 'essay');
  assert.equal(migrated.calendar[2].title, 'Redação');
});

test('migração v34 → v35 normaliza campos especializados de redação sem perder dados legados', () => {
  const migrated = migrateState({
    schemaVersion: 34,
    subjects: [],
    calendar: [
      { id: 'e1', date: '2026-11-19', kind: 'essay', title: 'Redação 1', status: 'Não iniciado' },
      {
        id: 'e2',
        date: '2026-11-18',
        kind: 'essay',
        title: 'Redação 2',
        status: 'Concluído',
        essayTheme: 'IA',
        essayScore: '920',
        essayMaxScore: 1000,
      },
      { id: 't1', date: '2026-11-20', kind: 'task', title: 'Tarefa comum', status: 'Não iniciado' },
    ],
  });
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.calendar[0].essayStatus, 'draft');
  assert.equal(migrated.calendar[0].essayTheme, null);
  assert.equal(migrated.calendar[0].essayScore, null);
  assert.equal(migrated.calendar[1].essayStatus, 'written');
  assert.equal(migrated.calendar[1].essayTheme, 'IA');
  assert.equal(migrated.calendar[1].essayScore, 920);
  assert.equal(migrated.calendar[1].essayMaxScore, 1000);
  assert.equal('essayStatus' in migrated.calendar[2], false);
});
