import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EDITAL_CAREER_HUBS,
  EDITAL_CAREER_SLUGS,
  EDITAL_PAGE_IDS,
  REFERENCE_WEEKLY_HOURS,
  buildEditalFaqs,
  buildEditalPageModel,
  careerSlugForEditalId,
  editalPageIdFromSearch,
  renderEditalCareerHubHtml,
  renderEditalIndexHtml,
  renderEditalPageHtml,
  selectRelatedEditais,
} from '../../src/domain/exams/edital-pages.js';
import { EXAM_PRESETS } from '../../src/domain/exams/exam-presets.js';

test('editais: só presets que o app importa, com a distribuição oficial da prova', () => {
  const presetIds = EXAM_PRESETS.map(preset => preset.id);
  for (const id of EDITAL_PAGE_IDS) assert.ok(presetIds.includes(id), id);

  const bb = buildEditalPageModel('bb-escriturario');
  assert.equal(bb.official, true);
  assert.equal(bb.totalQuestions, 70);
  assert.equal(
    bb.distribution.reduce((sum, row) => sum + row.questions, 0),
    70
  );
  assert.equal(Math.round(bb.distribution.reduce((sum, row) => sum + row.sharePercent, 0)), 100);
  // Horas proporcionais aos pontos, em meias horas, perto da semana de referência.
  const hours = bb.distribution.reduce((sum, row) => sum + row.hoursPerWeek, 0);
  assert.ok(Math.abs(hours - REFERENCE_WEEKLY_HOURS) <= 2, String(hours));
  assert.ok(bb.topicsCount > 50);

  const ti = buildEditalPageModel('caixa-tbn-ti');
  assert.equal(ti.official, false);
  assert.deepEqual(ti.distribution, []);
});

test('editais TJSP 2026: 70 questões por bloco, como nos editais 01 e 02/2026', () => {
  const byName = model =>
    Object.fromEntries(model.distribution.map(row => [row.name, row.questions]));
  const oficial = buildEditalPageModel('tjsp-oficial-justica');
  assert.deepEqual(byName(oficial), {
    'Língua Portuguesa': 15,
    'Conhecimentos Específicos': 40,
    Atualidades: 3,
    Matemática: 3,
    'Raciocínio Lógico': 4,
    Informática: 5,
  });
  const escrevente = buildEditalPageModel('tjsp-escrevente');
  assert.deepEqual(byName(escrevente), {
    'Língua Portuguesa': 16,
    'Conhecimentos em Direito': 30,
    Atualidades: 4,
    Matemática: 4,
    Informática: 9,
    'Raciocínio Lógico': 7,
  });
  for (const model of [oficial, escrevente]) {
    assert.equal(model.totalQuestions, 70);
    // Sem estimativa de incidência: a de BB/Caixa não vaza para tópicos compartilhados.
    assert.ok(
      model.subjects.every(subject => subject.topics.every(topic => topic.incidence === null))
    );
    const html = renderEditalPageHtml(model);
    assert.match(html, /a nota vai de 0 a 10/);
    assert.doesNotMatch(html, /A incidência é uma estimativa/);
  }
  const subjectsOf = model => model.subjects.map(subject => subject.name);
  assert.ok(subjectsOf(oficial).includes('Direito Civil'));
  assert.ok(!subjectsOf(escrevente).includes('Direito Civil'));
  assert.ok(subjectsOf(escrevente).includes('Redação'));
});

test('editais PC-SP 2023 e PRF 2021: distribuição oficial de cada prova', () => {
  const byName = id =>
    Object.fromEntries(buildEditalPageModel(id).distribution.map(row => [row.name, row.questions]));
  const escrivao = {
    'Noções de Direito': 30,
    'Noções de Criminologia': 14,
    'Noções de Informática': 10,
    'Noções de Lógica': 6,
    'Língua Portuguesa': 20,
  };
  assert.deepEqual(byName('pcsp-escrivao'), escrivao);
  assert.deepEqual(byName('pcsp-investigador'), escrivao);
  assert.equal(byName('pcsp-delegado')['Direitos Humanos'], 12);
  assert.equal(byName('pcsp-perito-criminal').Criminalística, 5);
  assert.deepEqual(byName('prf-policial'), {
    'Bloco I': 55,
    'Legislação de Trânsito': 30,
    'Bloco III': 35,
  });
  for (const id of /** @type {const} */ ([
    'pcsp-escrivao',
    'pcsp-investigador',
    'pcsp-delegado',
    'pcsp-perito-criminal',
  ])) {
    const model = buildEditalPageModel(id);
    assert.equal(model.totalQuestions, 80);
    assert.match(renderEditalPageHtml(model), /a nota vai de 0 a 100/);
  }
  const prf = buildEditalPageModel('prf-policial');
  assert.equal(prf.totalQuestions, 120);
  assert.match(renderEditalPageHtml(prf), /cada erro tira 1 ponto/);
  const subjectsOf = id => buildEditalPageModel(id).subjects.map(subject => subject.name);
  assert.ok(subjectsOf('prf-policial').includes('Legislação de Trânsito'));
  assert.ok(subjectsOf('pcsp-perito-criminal').includes('Química'));
  assert.ok(!subjectsOf('pcsp-escrivao').includes('Química'));
});

test('edital PF Administrativo 2025: 50 itens básicos e 70 específicos', () => {
  const model = buildEditalPageModel('pf-agente-administrativo');
  assert.equal(model.totalQuestions, 120);
  assert.deepEqual(Object.fromEntries(model.distribution.map(row => [row.name, row.questions])), {
    'Conhecimentos Básicos': 50,
    'Conhecimentos Específicos': 70,
  });
  const subjects = model.subjects.map(subject => subject.name);
  assert.ok(subjects.includes('Governança Pública'));
  assert.ok(subjects.includes('Legislação Aplicada à Polícia Federal'));
  assert.match(renderEditalPageHtml(model), /21 em Conhecimentos Específicos/);
});

test('editais do lote 2 (PF 2025, BB TI, INSS, Receita, TSE): total e distribuição batem com o edital', () => {
  const cases = /** @type {const} */ ([
    ['pf-delegado', 120, 'Direito Penal'],
    ['pf-agente-policia', 120, 'Contabilidade'],
    ['pf-perito-informatica', 120, 'Informática Forense'],
    ['bb-agente-tecnologia', 70, 'Desenvolvimento de Sistemas e Dados'],
    ['inss-tecnico', 120, 'Direito Previdenciário'],
    ['rfb-auditor-fiscal', 140, 'Legislação Aduaneira'],
    ['rfb-analista-tributario', 140, 'Legislação Tributária'],
    ['tse-analista-judiciario', 120, 'Direito Eleitoral'],
    ['tse-tecnico-administrativo', 120, 'Direito Eleitoral'],
  ]);
  for (const [id, total, subject] of cases) {
    const model = buildEditalPageModel(id);
    assert.equal(model.totalQuestions, total, id);
    assert.equal(
      model.distribution.reduce((n, row) => n + row.questions, 0),
      total,
      id
    );
    assert.ok(
      model.subjects.some(s => s.name === subject),
      `${id}: falta ${subject}`
    );
  }
});

test('editais: HTML com canônico, JSON-LD válido, botão de importar e sem quebrar a tag', () => {
  for (const id of EDITAL_PAGE_IDS) {
    const html = renderEditalPageHtml(buildEditalPageModel(id));
    assert.match(
      html,
      new RegExp(`<link rel="canonical" href="https://extratoestudos.com.br/editais/${id}">`)
    );
    assert.match(html, new RegExp(`href="/app\\?edital=${id}"`));
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(
      m => JSON.parse(m[1])
    );
    assert.deepEqual(
      blocks.map(block => block['@type']),
      ['Course', 'BreadcrumbList', 'FAQPage']
    );
    assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
  }
  const index = renderEditalIndexHtml(EDITAL_PAGE_IDS.map(buildEditalPageModel));
  for (const id of EDITAL_PAGE_IDS) assert.match(index, new RegExp(`href="/editais/${id}"`));

  const tricky = { ...buildEditalPageModel('caixa-tbn-ti'), title: '</script><b>x</b>' };
  const html = renderEditalPageHtml(tricky);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.ok(html.includes('\\u003c/script>'));
});

test('editais: todas as páginas estão no sitemap', () => {
  const sitemap = readFileSync(new URL('../../sitemap.xml', import.meta.url), 'utf8');
  assert.ok(sitemap.includes('<loc>https://extratoestudos.com.br/editais</loc>'));
  for (const id of EDITAL_PAGE_IDS)
    assert.ok(sitemap.includes(`<loc>https://extratoestudos.com.br/editais/${id}</loc>`), id);
});

test('editais: ?edital= só aceita os publicados', () => {
  assert.equal(editalPageIdFromSearch('?edital=caixa-tbn&x=1'), 'caixa-tbn');
  assert.equal(editalPageIdFromSearch('?edital=empty'), null);
  assert.equal(editalPageIdFromSearch('?edital=<script>'), null);
  assert.equal(editalPageIdFromSearch(''), null);
});

test('editais: hubs por carreira cobrem 100% dos editais sem colisão de slug', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  const editalIdSet = new Set(/** @type {readonly string[]} */ (EDITAL_PAGE_IDS));
  for (const careerSlug of EDITAL_CAREER_SLUGS) {
    assert.equal(editalIdSet.has(careerSlug), false, `Colisão de slug com edital: ${careerSlug}`);
  }

  const models = EDITAL_PAGE_IDS.map(buildEditalPageModel);
  let coveredCount = 0;
  for (const hub of EDITAL_CAREER_HUBS) {
    const careerModels = models.filter(m => careerSlugForEditalId(m.id) === hub.slug);
    assert.ok(careerModels.length > 0, `Hub vazio: ${hub.slug}`);
    coveredCount += careerModels.length;

    const hubHtml = renderEditalCareerHubHtml(hub, careerModels);
    assert.match(
      hubHtml,
      new RegExp(
        `<link rel="canonical" href="https://extratoestudos\\.com\\.br/editais/${hub.slug}">`
      )
    );
    assert.doesNotMatch(hubHtml, /<script(?! type="application\/ld\+json")/);
    assert.equal(emojiRegex.test(hubHtml), false);
    for (const m of careerModels) {
      assert.match(hubHtml, new RegExp(`href="/editais/${m.id}"`));
    }
    const hubLd = JSON.parse(
      hubHtml.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] || '{}'
    );
    assert.deepEqual(
      hubLd['@graph'].map(item => item['@type']),
      ['CollectionPage', 'ItemList', 'BreadcrumbList']
    );
  }
  assert.equal(coveredCount, EDITAL_PAGE_IDS.length);

  // Índice pesquisável inclui todos os hubs, busca e script externo CSP-safe
  const indexHtml = renderEditalIndexHtml(models);
  assert.match(indexHtml, /id="editalIndexSearch"/);
  assert.match(indexHtml, /src="\/src\/edital-index-search\.js"/);
  for (const slug of EDITAL_CAREER_SLUGS) {
    assert.match(indexHtml, new RegExp(`href="/editais/${slug}"`));
    assert.match(indexHtml, new RegExp(`data-edital-career-filter="${slug}"`));
  }

  // Editais relacionados nunca apontam para si próprios e mantêm CSP sem scripts extras
  const tjspModel = models.find(m => m.id === 'tjsp-escrevente');
  assert.ok(tjspModel);
  const related = selectRelatedEditais(tjspModel.id, models, 6);
  assert.equal(related.length, 6);
  assert.equal(
    related.some(item => item.id === tjspModel.id),
    false
  );
  assert.equal(related[0].id, 'tjsp-oficial-justica');

  const relatedPageHtml = renderEditalPageHtml(tjspModel, models);
  assert.match(relatedPageHtml, /Editais relacionados e próximos passos/);
  assert.match(relatedPageHtml, /href="\/editais\/tjsp-oficial-justica"/);
  assert.doesNotMatch(relatedPageHtml, /<script(?! type="application\/ld\+json")/);
});

test('SEO #7 e exames nacionais (OAB e ENEM): foco nas top 3 matérias, <details open> e título verticalizado', () => {
  const bb = buildEditalPageModel('bb-escriturario');
  const bbHtml = renderEditalPageHtml(bb);
  assert.match(bbHtml, /Edital verticalizado: matérias, pesos e plano de estudos/);
  assert.match(bbHtml, /Onde concentrar o foco nesta prova/);
  assert.ok((bbHtml.match(/<details open>/g) || []).length >= 2);

  const oab = buildEditalPageModel('oab-exame-ordem');
  assert.equal(oab.totalQuestions, 80);
  assert.equal(
    oab.distribution.reduce((sum, r) => sum + r.questions, 0),
    80
  );
  assert.equal(careerSlugForEditalId('oab-exame-ordem'), 'exames-nacionais');
  const oabHtml = renderEditalPageHtml(oab);
  assert.match(oabHtml, /Onde concentrar o foco nesta prova/);
  assert.ok((oabHtml.match(/<details open>/g) || []).length >= 2);

  const enem = buildEditalPageModel('enem-matriz');
  assert.equal(enem.totalQuestions, 180);
  assert.equal(
    enem.distribution.reduce((sum, r) => sum + r.questions, 0),
    180
  );
  assert.equal(careerSlugForEditalId('enem-matriz'), 'exames-nacionais');

  const curadoTi = buildEditalPageModel('caixa-tbn-ti');
  const tiHtml = renderEditalPageHtml(curadoTi);
  assert.doesNotMatch(tiHtml, /Onde concentrar o foco nesta prova/);
  assert.doesNotMatch(tiHtml, /<details open>/);
  assert.match(tiHtml, /href="\/ferramentas\/ciclo-de-estudos"/);

  // FAQ determinístico e links ?edital=<id> para ferramentas
  const faqs = buildEditalFaqs(bb);
  assert.equal(faqs.length, 3);
  assert.match(faqs[0].answer, /70 questões/);
  assert.match(bbHtml, /class="edital-faq"/);
  assert.match(bbHtml, /href="\/ferramentas\/ciclo-de-estudos\?edital=bb-escriturario"/);
  assert.match(bbHtml, /href="\/ferramentas\/calculadora-peso-edital\?edital=bb-escriturario"/);
  assert.match(bbHtml, /href="\/ferramentas\/modelo-caderno-de-erros\?edital=bb-escriturario"/);
});
