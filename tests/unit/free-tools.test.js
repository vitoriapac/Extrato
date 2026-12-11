import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { EDITAL_PAGE_IDS } from '../../src/domain/exams/edital-page-ids.js';
import { GUIDE_PAGE_SLUGS } from '../../src/domain/seo/guide-pages.js';
import { renderSitemapXml } from '../../src/domain/seo/sitemap.js';
import {
  TOOL_PAGES,
  TOOL_PAGE_SLUGS,
  buildExamWeightPresets,
  getToolPageBySlug,
  renderToolIndexHtml,
  renderToolPageHtml,
} from '../../src/domain/seo/tool-pages.js';
import {
  buildErrorNotebookSheetModel,
  calculateCebraspeNetScore,
  calculateHoursUntilExam,
  calculateQuestionGoalPlan,
  calculateWeightedExamScore,
  evaluateStudyPlanDiagnostic,
  generateWeightedStudyCycle,
  simulateSpacedRepetitionLoad,
} from '../../src/domain/tools/free-tools-calc.js';
import { FreeToolApp } from '../../src/ui/tools/FreeToolApp.js';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const emojiRegex = /\p{Extended_Pictographic}/u;

test('calculateHoursUntilExam conta dias civis e aplica margem sem depender do fuso', () => {
  const res = calculateHoursUntilExam({
    startDate: '2026-12-07', // segunda-feira
    examDate: '2026-12-14', // segunda-feira seguinte (5 uteis + 2 fim de semana)
    weekdayHours: 2,
    weekendHours: 5,
    bufferPercent: 10,
  });
  assert.equal(res.validRange, true);
  assert.equal(res.totalDays, 7);
  assert.equal(res.weekdaysCount, 5);
  assert.equal(res.weekendDaysCount, 2);
  assert.equal(res.grossHours, 20);
  assert.equal(res.netHours, 18);
  assert.equal(res.theoryHours, 10.8);
  assert.equal(res.questionsHours, 4.5);
  assert.equal(res.reviewHours, 2.7);

  const invalid = calculateHoursUntilExam({
    startDate: '2026-12-14',
    examDate: '2026-12-14',
    weekdayHours: 2,
    weekendHours: 4,
  });
  assert.equal(invalid.validRange, false);
});

test('generateWeightedStudyCycle pondera por peso × dificuldade e evita repetição seguida', () => {
  const res = generateWeightedStudyCycle({
    weeklyHours: 12,
    blockMinutes: 60,
    subjects: [
      { name: 'Português', weight: 20, difficulty: 2 },
      { name: 'Administrativo', weight: 30, difficulty: 3 },
      { name: 'Constitucional', weight: 20, difficulty: 1 },
    ],
  });
  assert.equal(res.totalBlocks, 12);
  assert.equal(res.allocations.length, 3);
  assert.ok(res.allocations[1].blocks >= res.allocations[2].blocks);
  for (let i = 1; i < res.sequence.length; i++) {
    assert.notEqual(
      res.sequence[i],
      res.sequence[i - 1],
      'Não deve repetir disciplina consecutiva'
    );
  }
});

test('calculateCebraspeNetScore calcula nota líquida, break-even 50% e projeção de chute', () => {
  const positive = calculateCebraspeNetScore({
    totalItems: 120,
    correct: 70,
    wrong: 20,
    penaltyRatio: 1,
    doubtItems: 20,
    estimatedDoubtAccuracy: 70,
  });
  assert.equal(positive.netScore, 50);
  assert.equal(positive.blank, 30);
  assert.equal(positive.breakEvenPercent, 50);
  assert.equal(positive.expectedDoubtDelta, 8);
  assert.equal(positive.verdict, 'responder');

  const negative = calculateCebraspeNetScore({
    totalItems: 120,
    correct: 70,
    wrong: 20,
    penaltyRatio: 1,
    doubtItems: 20,
    estimatedDoubtAccuracy: 35,
  });
  assert.equal(negative.expectedDoubtDelta, -6);
  assert.equal(negative.verdict, 'deixar_em_branco');
});

test('generateWeightedStudyCycle informa volta maior que a semana', () => {
  const res = generateWeightedStudyCycle({
    weeklyHours: 2,
    blockMinutes: 60,
    subjects: [
      { name: 'A', weight: 1, difficulty: 2 },
      { name: 'B', weight: 1, difficulty: 2 },
      { name: 'C', weight: 1, difficulty: 2 },
    ],
  });
  assert.equal(res.cycleHours, 3);
  assert.equal(res.weeksPerCycle, 1.5);
});

test('calculateCebraspeNetScore limita dúvidas aos itens em branco', () => {
  const full = calculateCebraspeNetScore({
    totalItems: 100,
    correct: 100,
    wrong: 0,
    doubtItems: 12,
    estimatedDoubtAccuracy: 70,
  });
  assert.equal(full.doubtItems, 0);
  assert.equal(full.projectedNetScore, 100);

  const some = calculateCebraspeNetScore({
    totalItems: 100,
    correct: 80,
    wrong: 15,
    doubtItems: 12,
    estimatedDoubtAccuracy: 70,
  });
  assert.equal(some.doubtItems, 5);
});

test('calculateWeightedExamScore identifica maior retorno marginal por +10 p.p.', () => {
  const res = calculateWeightedExamScore([
    { name: 'Básicos', questions: 30, questionWeight: 1, accuracyPercent: 80 },
    { name: 'Específicos', questions: 40, questionWeight: 2, accuracyPercent: 60 },
  ]);
  assert.equal(res.totalQuestions, 70);
  assert.equal(res.weightedMaxPoints, 110);
  assert.equal(res.weightedPointsEarned, 72);
  assert.equal(res.topLeverageSubject, 'Específicos');
  assert.equal(res.rows[1].marginalGain10pp, 8);
});

test('calculateQuestionGoalPlan, evaluateStudyPlanDiagnostic e buildErrorNotebookSheetModel operam corretamente', () => {
  const goal = calculateQuestionGoalPlan({
    daysRemaining: 70,
    topicsCount: 60,
    questionsPerTopic: 30,
    minutesPerQuestion: 3,
    studyDaysPerWeek: 6,
  });
  assert.equal(goal.totalQuestions, 1800);
  assert.equal(goal.effectiveStudyDays, 60);
  assert.equal(goal.questionsPerStudyDay, 30);
  assert.equal(goal.paceStatus, 'sustentavel');

  const diag = evaluateStudyPlanDiagnostic({
    weeklyHoursRealism: 0,
    weightAllocation: 2,
    spacedReview: 0,
    errorNotebook: 1,
    syllabusTracking: 2,
    restConsistency: 2,
  });
  assert.equal(diag.score, 58);
  assert.equal(diag.bottlenecks.length, 3);
  assert.equal(diag.bottlenecks[2].id, 'errorNotebook');

  const sheet = buildErrorNotebookSheetModel({
    examTitle: 'TJSP Escrevente',
    subjects: ['Português', 'Processo Civil'],
    rowsPerPage: 8,
    includeLegend: true,
  });
  assert.equal(sheet.rows.length, 8);
  assert.equal(sheet.rows[0].subjectHint, 'Português');
  assert.equal(sheet.rows[1].subjectHint, 'Processo Civil');
  assert.equal(sheet.legendItems.length, 4);
});

test('páginas SSR de /ferramentas e todas as 8 ferramentas têm Schema válido, zero inline scripts e links válidos', () => {
  assert.equal(TOOL_PAGES.length, 8);
  assert.equal(getToolPageBySlug('nao-existe'), null);

  const hubHtml = renderToolIndexHtml();
  assert.match(
    hubHtml,
    /<link rel="canonical" href="https:\/\/extratoestudos\.com\.br\/ferramentas">/
  );
  assert.doesNotMatch(hubHtml, /<script(?! type="application\/ld\+json")/);
  assert.equal(emojiRegex.test(hubHtml), false);

  const hubLd = JSON.parse(
    hubHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}'
  );
  assert.deepEqual(
    hubLd['@graph'].map(item => item['@type']),
    ['CollectionPage', 'ItemList', 'BreadcrumbList']
  );

  const presets = buildExamWeightPresets();
  assert.ok(presets.length >= 10);

  for (const tool of TOOL_PAGES) {
    assert.ok(getToolPageBySlug(tool.slug));
    const presetsForTool = tool.usesExamPresets ? presets : [];
    const ssrHtml = renderToString(
      h(FreeToolApp, { slug: tool.slug, examPresets: presetsForTool })
    );
    const html = renderToolPageHtml(
      tool,
      ssrHtml,
      tool.usesExamPresets ? { examPresets: presetsForTool } : undefined
    );

    assert.match(
      html,
      new RegExp(
        `<link rel="canonical" href="https://extratoestudos\\.com\\.br/ferramentas/${tool.slug}">`
      )
    );
    assert.match(
      html,
      /property="og:image" content="https:\/\/extratoestudos\.com\.br\/assets\/og\/og-ferramentas\.png"/
    );
    assert.match(html, /<script src="\/src\/tools\.bundle\.js" defer><\/script>/);
    assert.doesNotMatch(
      html,
      /<script(?![^>]*(?:type="application\/(?:ld\+)?json"|src="\/src\/tools\.bundle\.js"))/
    );
    assert.equal(emojiRegex.test(html), false);

    for (const m of html.matchAll(/href="\/guias\/([a-z0-9-]+)"/g)) {
      assert.ok(GUIDE_PAGE_SLUGS.includes(/** @type {any} */ (m[1])), `Guia inexistente: ${m[1]}`);
    }
    for (const m of html.matchAll(/href="\/ferramentas\/([a-z0-9-]+)"/g)) {
      assert.ok(
        TOOL_PAGE_SLUGS.includes(/** @type {any} */ (m[1])),
        `Ferramenta inexistente: ${m[1]}`
      );
    }
    for (const m of html.matchAll(/href="\/editais\/([a-z0-9-]+)"/g)) {
      assert.ok(EDITAL_PAGE_IDS.includes(/** @type {any} */ (m[1])), `Edital inexistente: ${m[1]}`);
    }

    const ld = JSON.parse(
      html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}'
    );
    assert.deepEqual(
      ld['@graph'].map(item => item['@type']),
      ['WebApplication', 'BreadcrumbList', 'FAQPage']
    );
  }
});

test('renderSitemapXml e buildProductionDist empacotam /ferramentas, os 8 HTMLs e tools.bundle.js', async () => {
  const xml = renderSitemapXml(
    ['bb-escriturario'],
    '2026-12-05',
    ['como-montar-ciclo-de-estudos'],
    TOOL_PAGE_SLUGS
  );
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/ferramentas<\/loc>/);
  for (const slug of TOOL_PAGE_SLUGS) {
    assert.match(
      xml,
      new RegExp(`<loc>https://extratoestudos\\.com\\.br/ferramentas/${slug}</loc>`)
    );
  }

  const { buildProductionDist } = await import('../../scripts/build-prod.mjs');
  const out = await mkdtemp(join(tmpdir(), 'tools-dist-'));
  try {
    await buildProductionDist({ outDir: out, compile: false });
    const hub = await readFile(join(out, 'ferramentas.html'), 'utf8');
    const bundle = await readFile(join(out, 'src', 'tools.bundle.js'), 'utf8');
    assert.match(hub, /Ferramentas gratuitas para concursos/);
    assert.ok(bundle.length > 500);
    for (const slug of TOOL_PAGE_SLUGS) {
      const page = await readFile(join(out, 'ferramentas', `${slug}.html`), 'utf8');
      assert.match(page, new RegExp(`data-tool-slug="${slug}"`));
      assert.match(page, /src="\/src\/tools\.bundle\.js\?v=[0-9a-f]{12}"/);
    }
    const mentor = await readFile(join(out, 'mentor.html'), 'utf8');
    assert.match(mentor, /src="\/src\/mentor\.bundle\.js\?v=[0-9a-f]{12}"/);
  } finally {
    await rm(out, { recursive: true, force: true });
  }

  assert.match(read('sitemap.xml'), /\/ferramentas<\/loc>/);
  assert.match(read('landing.html'), /href="\/ferramentas"/);
});

test('simulateSpacedRepetitionLoad compara modelo fixo vs SM-2 e HoursUntilExamTool expõe handoff para /app', () => {
  const easy = simulateSpacedRepetitionLoad({
    newTopicsPerWeek: 6,
    minutesPerReview: 10,
    weeks: 12,
    difficulty: 'facil',
  });
  assert.equal(easy.weeks.length, 12);
  assert.ok(easy.totalSm2Reviews < easy.totalFixedReviews);
  assert.ok(easy.savedReviewsPercent > 0);

  const hard = simulateSpacedRepetitionLoad({
    newTopicsPerWeek: 6,
    minutesPerReview: 10,
    weeks: 12,
    difficulty: 'dificil',
  });
  assert.ok(hard.totalSm2Reviews >= easy.totalSm2Reviews);

  const simSsr = renderToString(
    h(FreeToolApp, { slug: 'simulador-revisao-espacada', examPresets: [] })
  );
  assert.match(simSsr, /Simulador de carga de revisão espaçada/);
  assert.match(simSsr, /Aplicar revisão SM-2 grátis no Extrato/);

  const hoursSsr = renderToString(h(FreeToolApp, { slug: 'horas-ate-a-prova', examPresets: [] }));
  assert.match(hoursSsr, /Abrir esse plano grátis no Extrato/);

  const cycleTool = getToolPageBySlug('ciclo-de-estudos');
  assert.equal(cycleTool?.usesExamPresets, true);
  const cycleSsr = renderToString(
    h(FreeToolApp, { slug: 'ciclo-de-estudos', examPresets: buildExamWeightPresets() })
  );
  assert.match(cycleSsr, /Carregar matérias de um edital/);

  const qgoalSsr = renderToString(
    h(FreeToolApp, { slug: 'meta-questoes-concurso', examPresets: [] })
  );
  assert.match(qgoalSsr, /Abrir meta de questões grátis no Extrato/);

  const weightsSsr = renderToString(
    h(FreeToolApp, { slug: 'calculadora-peso-edital', examPresets: buildExamWeightPresets() })
  );
  assert.match(weightsSsr, /Levar pesos simulados para o Extrato/);
});
