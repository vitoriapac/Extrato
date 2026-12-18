import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderPresetStep,
  renderSelectionStep,
  renderPreviewStep,
} from '../../src/features/exam-import/exam-import-renderer.js';
const esc = value =>
  String(value).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
test('renderer do importador compõe as três etapas a partir do view-model', () => {
  const preset = renderPresetStep(
    {
      preset: { id: 'bb', version: '1', description: 'BB' },
      presets: [{ id: 'bb', name: 'Banco do Brasil', description: 'BB' }],
    },
    { escapeHtml: esc, escapeAttr: esc }
  );
  assert.match(preset, /Banco do Brasil/);
  const selection = renderSelectionStep(
    {
      visibleSubjects: [
        { id: 's1', name: 'Português', selectedCount: 1, totalCount: 2, checked: false },
      ],
      selectedTopics: 1,
      totalTopics: 2,
    },
    { escapeHtml: esc, escapeAttr: esc }
  );
  assert.match(selection, /1 de 2/);
  assert.match(selection, /data-exam-subject="s1"/);
  const preview = renderPreviewStep(
    { preview: { catalogVersion: 'v1', addedSubjects: 1, addedTopics: 2, existingTopics: 3 } },
    { escapeHtml: esc }
  );
  assert.match(preview, /2/);
  assert.match(preview, /3/);
});
test('filtros BB/Caixa só aparecem em editais bancários', () => {
  const subjects = [{ id: 's', name: 'Direito Penal', topics: [{ key: 't', name: 'Peculato' }] }];
  const step = examTags =>
    renderSelectionStep(
      { preset: { examTags, subjects }, visibleSubjects: subjects },
      { escapeHtml: esc }
    );
  assert.doesNotMatch(step(['tjsp-escrevente']), /data-exam-select="bb"/);
  assert.match(step(['tjsp-escrevente']), /data-exam-select="all"/);
  assert.match(step(['bb-escriturario']), /data-exam-select="bb"/);
});

test('passo 1 busca concurso por nome ou descrição, sem acento', async () => {
  const { buildExamImportViewModel } =
    await import('../../src/features/exam-import/exam-import-view-model.js');
  const presets = [
    { id: 'pf-adm-contador', name: 'PF — Contador', description: 'PF Administrativo' },
    {
      id: 'cnu25-bloco-1',
      name: 'CNU 2025 — Bloco 1',
      description: 'Seguridade Social: Saúde, Assistência e Previdência (INSS)',
    },
  ];
  const state = { step: 1, topicIds: new Set(), presetQuery: 'previdencia inss' };
  const model = buildExamImportViewModel({ state, presets });
  assert.deepEqual(
    model.presets.map(p => p.id),
    ['cnu25-bloco-1']
  );
  assert.equal(
    buildExamImportViewModel({ state, presets, preset: presets[0] }).canContinue,
    false,
    'edital escondido pela busca'
  );
  assert.equal(buildExamImportViewModel({ state, presets, preset: presets[1] }).canContinue, true);
  const html = renderPresetStep(model, { escapeHtml: esc });
  assert.match(html, /id="examPresetSearch" value="previdencia inss"/);
  assert.equal((html.match(/name="examPreset"/g) || []).length, 1);
  const empty = buildExamImportViewModel({ state: { ...state, presetQuery: 'xyz' }, presets });
  assert.match(renderPresetStep(empty, { escapeHtml: esc }), /Nenhum concurso encontrado/);
});

test('prévia avisa quais disciplinas ficam para o Pro quando o edital passa do limite', () => {
  const withLimit = renderPreviewStep({
    preview: { addedSubjects: 8, beyondLimit: ['Redação', 'Inglês <b>'], subjectLimit: 8 },
  });
  assert.match(withLimit, /class="exam-import-limit"/);
  assert.match(withLimit, /até 8 disciplinas/);
  assert.match(withLimit, /Ficam para o Pro: Redação, Inglês &lt;b&gt;\./);
  assert.doesNotMatch(renderPreviewStep({ preview: { addedSubjects: 3 } }), /exam-import-limit/);
});

test('passo 2 mostra aviso antecipado do limite gratuito quando seleção excede o plano', () => {
  const subjects = [{ id: 's1', name: 'Português', topics: [{ key: 's1:t1', name: 'Crase' }] }];
  const withLimit = renderSelectionStep(
    {
      preset: { examTags: [], subjects },
      visibleSubjects: subjects,
      stepLimitNotice: { beyondLimit: ['Inglês', 'Física'], subjectLimit: 8 },
    },
    { escapeHtml: esc, escapeAttr: esc }
  );
  assert.match(withLimit, /class="exam-import-limit"/);
  assert.match(withLimit, /até 8 disciplinas/);
  assert.match(withLimit, /Inglês, Física/);
  assert.match(withLimit, /Desmarque outra disciplina/);
  // Corte já aplicado na lista: diz o critério e como trocar.
  const leftOut = renderSelectionStep(
    {
      preset: { examTags: [], subjects },
      visibleSubjects: subjects,
      stepLimitNotice: { beyondLimit: [], leftOut: ['Inglês'], subjectLimit: 8 },
    },
    { escapeHtml: esc, escapeAttr: esc }
  );
  assert.match(leftOut, /maior peso na prova/);
  assert.match(leftOut, /Ficou desmarcada: Inglês/);
  assert.match(leftOut, /Desmarque uma e marque a que preferir/);
  assert.doesNotMatch(
    renderSelectionStep(
      { preset: { examTags: [], subjects }, visibleSubjects: subjects },
      { escapeHtml: esc, escapeAttr: esc }
    ),
    /exam-import-limit/
  );
});
