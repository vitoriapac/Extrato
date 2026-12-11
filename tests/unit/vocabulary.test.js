import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPedagogicalMatrixSection } from '../../src/ui/performance/performance-matrix-renderer.js';
import { calculateApprovalSimuladosMetric } from '../../src/domain/analytics/approval-metrics.js';
import { renderPerformanceExecutiveSummary } from '../../src/ui/performance/performance-executive-summary-renderer.js';
import { EVIDENCE_LABELS } from '../../src/ui/performance/evidence-badge.js';

const escapeHtml = value => String(value);

// O app é ESM com divisão de código: o texto do app está no bundle principal e em src/chunks/.
async function readAppBundleSource() {
  const { readFileSync, readdirSync } = await import('node:fs');
  const chunks = new URL('../../src/chunks/', import.meta.url);
  return [
    readFileSync(new URL('../../src/app.bundle.js', import.meta.url), 'utf8'),
    ...readdirSync(chunks).map(name => readFileSync(new URL(name, chunks), 'utf8')),
  ].join(String.fromCharCode(10));
}

test('domínio e retenção da Matriz saem sempre em /100, nunca em %', () => {
  const html = renderPedagogicalMatrixSection(
    {
      items: [{ name: 'Informática', mastery: 47, retention: 55, studyMinutes: 60 }],
      thresholdMastery: 70,
      thresholdRetention: 60,
      quadrantCounts: {},
    },
    { escapeHtml }
  );
  assert.match(html, /domínio 47\/100 · retenção 55\/100/);
  assert.doesNotMatch(html, /domínio \d+(,\d)?%/);
});

test('"confiança" fica só na faixa projetada; o selo de amostra usa "evidência"', () => {
  assert.equal(EVIDENCE_LABELS.low, 'evidência baixa');
});

test('fator Simulados da Prontidão diz quantos e a janela', () => {
  const sims = Array.from({ length: 6 }, (_, i) => ({ nota: 70 + i, totalQuestions: 40 }));
  const result = calculateApprovalSimuladosMetric(sims);
  assert.match(
    result.detail,
    /^5 últimos de 6 simulados, todo o histórico · média ponderada \d+(,\d)?%$/
  );
});

test('resumo: contagem comparável diz de quantos simulados do histórico', () => {
  const base = {
    rangeLabel: 'Últimos 30 dias',
    situation: {
      status: /** @type {const} */ ('on_track'),
      confidence: 'low',
      target: 80,
      simulationAccuracy: 81,
      band: null,
      simulationCount: 3,
      simulationTotal: 5,
    },
    change: null,
    base: { resolved: 40, sessions: 5, smallSample: false },
  };
  const html = renderPerformanceExecutiveSummary(base, { escapeHtml });
  assert.match(html, /3 de 5 simulados, últimos 90 dias/);
});

test('subaba: um "Copiar link" e linha de comparação só quando há comparação', async () => {
  const { renderPerformanceChromeHtml } =
    await import('../../src/ui/performance/performance-page.js');
  const range = { label: 'Últimos 30 dias', previous: { start: '2026-09-15', end: '2026-10-14' } };
  const chrome = state =>
    renderPerformanceChromeHtml({ viewState: state, range, activeExamCount: 0, escapeHtml });
  const on = chrome({ section: 'overview', period: '30d', comparePrevious: true });
  const off = chrome({ section: 'overview', period: '30d', comparePrevious: false });
  const diagnosis = chrome({ section: 'diagnosis', period: '30d', comparePrevious: true });
  assert.match(on, /comparação: /);
  assert.doesNotMatch(off, /comparação: /);
  assert.doesNotMatch(diagnosis, /comparação: /);
  for (const html of [on, off, diagnosis])
    assert.equal((html.match(/data-performance-copy-link/g) || []).length, 1);
});

test('bundle: sem "domínio N%", "Gap de" nem "Presença" como rótulo de incidência nas telas de análise', async () => {
  const bundle = await readAppBundleSource();
  assert.doesNotMatch(bundle, /[Dd]omínio \d+(,\d)?%/);
  assert.doesNotMatch(bundle, /Gap de \$\{/);
  assert.doesNotMatch(bundle, /<p>Presença \$\{/);
  assert.doesNotMatch(bundle, /confiança do índice/);
});

test('simulados: cada cálculo tem um nome e a conta canônica aparece na explicação da projeção', async () => {
  const { buildProjectionEvidenceExplanation } =
    await import('../../src/application/projection/build-projection-evidence-explanation.js');
  const explanation = buildProjectionEvidenceExplanation({
    evidence: { observationCount: 3, excludedCount: 3, sampleSize: 480, spanDays: 60 },
    projection: { calibratedSimulationBand: { low: 69, high: 93 } },
  });
  const registered = explanation.facts.find(
    f => f.label === 'Simulados válidos dos últimos 90 dias'
  );
  assert.equal(registered.value, 6);
  assert.equal(explanation.facts.find(f => f.label === 'Simulados comparáveis').value, 3);
  assert.match(explanation.method, /mediana dos três últimos simulados comparáveis/);
  assert.match(explanation.method, /média ponderada dos cinco últimos/);
  assert.match(explanation.method, /média da aba Simulados é simples e só do período/);
});

test('a faixa projetada não repete os números no resumo e o aviso comum do Diagnóstico vale uma vez', async () => {
  const summary = renderPerformanceExecutiveSummary(
    {
      rangeLabel: 'Últimos 30 dias',
      situation: {
        status: 'attention',
        confidence: 'low',
        target: 80,
        simulationAccuracy: 81,
        band: { low: 69, high: 93 },
        simulationCount: 3,
        simulationTotal: 6,
      },
      change: null,
      base: { resolved: 40, sessions: 5, smallSample: false },
    },
    { escapeHtml }
  );
  assert.doesNotMatch(summary, /69%|93%/);
  assert.match(summary, /Projeção até a prova/);

  const { renderConsolidatedDiagnosis } =
    await import('../../src/ui/renderers/consolidated-diagnosis-renderer.js');
  const { SHARED_SIGNALS_LIMITATION } =
    await import('../../src/application/diagnostics/build-consolidated-signals.js');
  const item = n => ({
    subjectId: 's',
    topicId: `t${n}`,
    name: `Tópico ${n}`,
    granularity: 'topic',
    primarySignal: 'gap',
    severity: 'high',
    severityLabel: 'Alta',
    state: 'attention',
    evidenceQuality: 'moderate',
    evidence: { label: 'Moderada' },
    limitation: SHARED_SIGNALS_LIMITATION,
    signals: [{ kind: 'gap', active: true, reasons: ['Lacuna'], period: null }],
  });
  const html = renderConsolidatedDiagnosis(
    { topics: [item(1), item(2), item(3)], subjects: [] },
    { studyActionForItem: () => null, escapeHtml, escapeAttr: escapeHtml }
  );
  assert.equal(html.split('Sinais podem compartilhar observações').length - 1, 1);
});

test('card do Diagnóstico: ação tonal (repetida na lista), as demais discretas, e ícone de alerta só para risco', async () => {
  const { renderConsolidatedDiagnosis } =
    await import('../../src/ui/renderers/consolidated-diagnosis-renderer.js');
  const row = severity => ({
    subjectId: 's',
    topicId: 't',
    name: 'Tópico',
    granularity: 'topic',
    primarySignal: 'gap',
    severity,
    severityLabel: severity === 'high' ? 'Crítica' : 'Importante',
    state: 'attention',
    evidenceQuality: 'moderate',
    evidence: { label: 'Moderada' },
    signals: [{ kind: 'gap', active: true, reasons: ['Lacuna'], period: null }],
  });
  const render = severity =>
    renderConsolidatedDiagnosis(
      { topics: [row(severity)], subjects: [] },
      {
        studyActionForItem: () => ({
          id: 'a',
          source: 'x',
          activityType: 'review',
          label: 'Iniciar revisão',
        }),
        escapeHtml: v => String(v),
        escapeAttr: v => String(v),
      }
    );
  const warning = render('medium');
  const danger = render('high');
  const buttons = html => html.match(/<button class="btn [a-z ]*"/g);
  assert.deepEqual(buttons(warning), [
    '<button class="btn tonal small"',
    '<button class="btn tertiary small"',
    '<button class="btn tertiary small"',
  ]);
  assert.match(warning, /aria-label="Iniciar revisão: Tópico"/);
  assert.match(warning, /<summary aria-label="Detalhes: Tópico">/);
  assert.doesNotMatch(warning, /status-badge--warning"[^>]*><svg/);
  assert.match(danger, /status-badge--danger"[^>]*><svg/);
});

test('bundle: filtros de retenção por evidência, pesos nomeados e lacuna/impacto em /100', async () => {
  const bundle = await readAppBundleSource();
  assert.doesNotMatch(bundle, /Todas as confianças|Confiança alta|Filtrar retenção por confiança/);
  assert.doesNotMatch(bundle, /'(Cobertura|Domínio|Retenção|Consistência|Simulados) · \d+%'/);
  assert.match(bundle, /Cobertura \(peso 30%\)/);
  assert.doesNotMatch(bundle, /impacto \$\{[^}]*examImpact[^}]*\}%/);
});

test('contrato de grandezas: cobertura e retenção em /100, "ritmo em construção" e "base histórica" da banca', async () => {
  const bundle = await readAppBundleSource();
  assert.match(bundle, /coverage:\["Cobertura","\/100"\]/);
  assert.doesNotMatch(bundle, /Fase de Constru[cç][aã]o|Fase de constru[cç][aã]o de base/);
  assert.match(bundle, /base histórica/);
  assert.doesNotMatch(bundle, /· evidência \$\{[^}]*row\.confidenceLabel/);
  assert.match(bundle, /Igual ao volume: todo o estudo da semana teve crédito/);
});

test('modos da comparação entre disciplinas: estado aceita só os quatro e o renderer marca o ativo', async () => {
  const { createPerformanceViewState, updatePerformanceViewState, COMPARE_MODES } =
    await import('../../src/application/performance/performance-view-state.js');
  assert.deepEqual([...COMPARE_MODES], ['accuracy', 'trend', 'progress', 'radar']);
  const state = createPerformanceViewState();
  assert.equal(state.compareMode, 'accuracy');
  assert.equal(updatePerformanceViewState(state, { compareMode: 'radar' }).compareMode, 'radar');
  assert.equal(updatePerformanceViewState(state, { compareMode: 'xyz' }).compareMode, 'accuracy');
});

test('nomes fixos de ação (D-A): "Sugestão do diagnóstico" e "Plano de hoje"; nenhum rótulo antigo na UI', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const walk = dir =>
    readdirSync(dir).flatMap(name => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  const files = [...walk('src/ui'), ...walk('src/application')].filter(
    path => /\.(ts|tsx)$/.test(path) && !path.endsWith('SalesLandingPage.tsx')
  );
  const retired = [
    /Sugestão fora do plano/,
    /Recomendação estratégica/,
    /SUGESTÃO OPCIONAL/,
    /PRÓXIMA MELHOR AÇÃO/i,
    /aparece em Próxima ação/,
    /Próxima ação indisponível/,
    /Alinhado à Próxima ação/,
    /Da prova à próxima ação/,
    /revisões? vencidas?/i,
    /Revisões e tarefas pendentes/,
    /Questões e Simulados/,
  ];
  for (const path of files) {
    // Só texto de interface: comentários de código ficam de fora.
    const text = readFileSync(path, 'utf8')
      .split('\n')
      .filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line))
      .join('\n');
    for (const pattern of retired) assert.doesNotMatch(text, pattern, `${path}: ${pattern}`);
  }
});

test('nomes das abas secundárias são os mesmos na barra do desktop e no Menu do celular (D-I)', async () => {
  const { readFileSync } = await import('node:fs');
  const { h } = await import('preact');
  const { render } = await import('preact-render-to-string');
  const { MobileMoreMenu } = await import('../../src/ui/components/MobileMoreMenu.js');
  const html = readFileSync('index.html', 'utf8');
  const desktop = id => {
    const start = html.indexOf(`id="tab-${id}"`);
    const button = html.slice(start, html.indexOf('</button>', start));
    const long = button.match(/tab-label-long">([^<]+)</);
    const text = long ? long[1] : button.match(/class="tab-label">([^<]+)</)[1];
    return text.replace(/&amp;/g, '&').trim();
  };
  const menu = render(
    h(MobileMoreMenu, {
      activeTab: 'dashboard',
      open: true,
      onOpenChange: () => {},
      onSelectTab: () => {},
    })
  );
  for (const id of ['questoes', 'desempenho', 'disciplinas', 'metas', 'instrucoes']) {
    const name = desktop(id);
    assert.ok(menu.replace(/&amp;/g, '&').includes(name), `menu móvel sem "${name}" (aba ${id})`);
  }
});
