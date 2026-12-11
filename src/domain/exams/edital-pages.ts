/**
 * Páginas públicas de editais (PLANO-EVOLUCAO-SAAS 4.1): geradas no build, uma por preset
 * que o app importa de verdade, mais hubs por carreira e índice pesquisável.
 */
import { EXAM_PRESETS } from './exam-presets.js';
import { EXAM_PROFILES } from './exam-profiles.js';
import { EXAM_SOURCES } from './exam-constants.js';
import { PUBLIC_SEO_LASTMOD } from '../seo/sitemap.js';
import { renderPublicFooter, renderPublicHeader } from '../seo/public-chrome.js';
import type { EditalPageId } from './edital-page-ids.js';
import {
  EDITAL_CAREER_HUBS,
  EDITAL_CAREER_SLUGS,
  careerSlugForEditalId,
  getEditalCareerHub,
  selectRelatedEditais,
  type EditalCareerHub,
  type EditalCareerSlug,
} from './edital-careers.js';

export { EDITAL_PAGE_IDS, editalPageIdFromSearch, type EditalPageId } from './edital-page-ids.js';
export {
  EDITAL_CAREER_HUBS,
  EDITAL_CAREER_SLUGS,
  careerSlugForEditalId,
  getEditalCareerHub,
  selectRelatedEditais,
  type EditalCareerHub,
  type EditalCareerSlug,
};

export const SITE_URL = 'https://extratoestudos.com.br';
const OG_IMAGE_URL = `${SITE_URL}/assets/og/og-editais.png`;
/** Semana de referência para as horas sugeridas, proporcionais aos pontos da prova. */
export const REFERENCE_WEEKLY_HOURS = 20;

interface DisciplineRow {
  name: string;
  questions: number;
  questionWeight: number;
  points: number;
  sharePercent: number;
  hoursPerWeek: number;
}

export interface EditalPageModel {
  id: EditalPageId;
  title: string;
  description: string;
  sourceLabel: string;
  official: boolean;
  totalQuestions: number | null;
  totalPoints: number | null;
  scoringNote: string | null;
  distribution: DisciplineRow[];
  subjects: { name: string; topics: { name: string; incidence: string | null }[] }[];
  topicsCount: number;
}

export function buildEditalPageModel(id: EditalPageId): EditalPageModel {
  const preset = EXAM_PRESETS.find(item => item.id === id);
  if (!preset) throw new Error(`Preset de edital inexistente: ${id}`);
  const sourceId = preset.sources[0];
  const source = (EXAM_SOURCES as Record<string, { official: boolean; label: string }>)[sourceId];
  const profile = EXAM_PROFILES[sourceId] as
    | {
        totalQuestions: number;
        totalObjectivePoints: number;
        scoringNote?: string;
        disciplines: Record<
          string,
          { questions: number; questionWeight: number; totalPoints: number }
        >;
      }
    | undefined;
  const totalPoints = profile?.totalObjectivePoints ?? null;
  const distribution: DisciplineRow[] = profile
    ? Object.entries(profile.disciplines)
        .map(([name, row]) => ({
          name,
          questions: row.questions,
          questionWeight: row.questionWeight,
          points: row.totalPoints,
          sharePercent: Math.round((row.totalPoints / profile.totalObjectivePoints) * 1000) / 10,
          hoursPerWeek:
            Math.round(
              (row.totalPoints / profile.totalObjectivePoints) * REFERENCE_WEEKLY_HOURS * 2
            ) / 2,
        }))
        .sort((a, b) => b.points - a.points)
    : [];
  const subjects = preset.subjects.map(subject => ({
    name: (subject as { name?: string }).name || '',
    // Incidência do próprio concurso: tópicos compartilhados não herdam a estimativa de outra prova.
    topics: (
      subject.topics as {
        name: string;
        examMetrics?: Record<string, { incidenceLevel?: string }>;
      }[]
    ).map(topic => ({
      name: topic.name,
      incidence: topic.examMetrics?.[sourceId]?.incidenceLevel ?? null,
    })),
  }));
  return {
    id,
    title: preset.name,
    description: preset.description,
    sourceLabel: source?.label || 'Catálogo do Extrato de Estudos',
    official: Boolean(source?.official),
    totalQuestions: profile?.totalQuestions ?? null,
    totalPoints,
    scoringNote: profile?.scoringNote ?? null,
    distribution,
    subjects,
    topicsCount: subjects.reduce((sum, subject) => sum + subject.topics.length, 0),
  };
}

const escapeHtml = (value: unknown) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const formatNumber = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
// JSON-LD dentro de <script>: "<" escapado impede fechar a tag por dentro do texto.
const jsonLd = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');

const PRESET_ENABLED_TOOL_SLUGS = new Set([
  'ciclo-de-estudos',
  'calculadora-peso-edital',
  'modelo-caderno-de-erros',
]);

export interface EditalFaqItem {
  question: string;
  answer: string;
}

/**
 * Gera perguntas frequentes determinísticas e exclusivas para cada edital com base na estrutura real da prova.
 */
export function buildEditalFaqs(model: EditalPageModel): EditalFaqItem[] {
  const countQuestion = `Quantas matérias e tópicos tem o edital verticalizado de ${model.title}?`;
  const countAnswer = model.totalQuestions
    ? `São ${model.subjects.length} matéria(s) e ${model.topicsCount} tópicos organizados neste edital verticalizado, cobrindo ${model.totalQuestions} questões na prova objetiva (${model.sourceLabel}).`
    : `São ${model.subjects.length} matéria(s) e ${model.topicsCount} tópicos organizados neste catálogo curado pelo Extrato de Estudos para orientar revisões e simulados.`;

  const top3 = model.distribution.slice(0, 3);
  const topSum = Math.min(
    100,
    Math.round(top3.reduce((sum, row) => sum + row.sharePercent, 0) * 10) / 10
  );
  const weightQuestion = `Quais disciplinas concentram maior peso em ${model.title}?`;
  const weightAnswer = top3.length
    ? `As frentes de maior peso na nota objetiva são ${top3
        .map(row => `${row.name} (${formatNumber(row.sharePercent)}%)`)
        .join(
          ', '
        )}, somando ${formatNumber(topSum)}% da prova.${model.scoringNote ? ` Regra de pontuação: ${model.scoringNote}.` : ''}`
    : `Este catálogo não tem distribuição oficial de pontos publicada; vale repartir o tempo semanal equilibrando a dificuldade atual e a recorrência em provas anteriores.`;

  const cycleQuestion = `Como montar um ciclo de estudos grátis para ${model.title}?`;
  const cycleAnswer = model.distribution.length
    ? `Clique em "Importar no Extrato" para abrir as ${model.subjects.length} matérias e ${model.topicsCount} tópicos no navegador sem cadastro, ou gere seu ciclo ponderado diretamente pelas ${model.distribution.length} frentes da prova considerando uma semana base de ${REFERENCE_WEEKLY_HOURS} h.`
    : `Clique em "Importar no Extrato" para abrir todas as ${model.subjects.length} matérias e ${model.topicsCount} tópicos no navegador sem cadastro, e combine com a calculadora de horas até a prova.`;

  return [
    { question: countQuestion, answer: countAnswer },
    { question: weightQuestion, answer: weightAnswer },
    { question: cycleQuestion, answer: cycleAnswer },
  ];
}

function normalizeSearchIndexText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Seleciona os índices das 2 a 3 matérias de maior peso no edital para virem expandidas (`<details open>`).
 * Quando a distribuição usa blocos genéricos (ex.: "Conhecimentos Específicos"), cai nas 2 primeiras.
 */
export function selectPrioritySubjectIndices(model: EditalPageModel): Set<number> {
  if (!model.distribution.length || !model.subjects.length) return new Set();
  const topNames = model.distribution.slice(0, 3).map(row => normalizeSearchIndexText(row.name));
  const indices = new Set<number>();

  model.subjects.forEach((subject, idx) => {
    const subNorm = normalizeSearchIndexText(subject.name);
    const matches = topNames.some(
      top =>
        subNorm === top || (subNorm.length >= 5 && (top.includes(subNorm) || subNorm.includes(top)))
    );
    if (matches && indices.size < 3) indices.add(idx);
  });

  if (indices.size < Math.min(2, model.subjects.length)) {
    for (let i = 0; i < Math.min(2, model.subjects.length); i++) {
      indices.add(i);
    }
  }
  return indices;
}

function pageHead(
  title: string,
  description: string,
  path: string,
  structuredData: unknown[]
): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${SITE_URL}${path}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="Extrato de Estudos">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${SITE_URL}${path}">
  <meta property="og:image" content="${OG_IMAGE_URL}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${OG_IMAGE_URL}">
  <link rel="icon" type="image/svg+xml" href="/icons/app-icon.svg">
  <link rel="stylesheet" href="/styles/fonts.css">
  <link rel="stylesheet" href="/styles/tokens.css">
  <link rel="stylesheet" href="/styles/public-pages.css">
${structuredData.map(data => `  <script type="application/ld+json">${jsonLd(data)}</script>`).join('\n')}
</head>`;
}

export function renderEditalPageHtml(
  model: EditalPageModel,
  allModels: readonly EditalPageModel[] = []
): string {
  const path = `/editais/${model.id}`;
  const importHref = `/app?edital=${model.id}`;
  const careerSlug = careerSlugForEditalId(model.id);
  const careerHub = getEditalCareerHub(careerSlug);
  const title = `${model.title} — Edital verticalizado: matérias, pesos e plano de estudos · Extrato de Estudos`;
  const description = model.totalQuestions
    ? `${model.title} — Edital verticalizado: ${model.totalQuestions} questões, peso de cada matéria, horas sugeridas por semana e ${model.topicsCount} tópicos. Importe no Extrato e comece a estudar.`
    : `${model.title} — Edital verticalizado: ${model.subjects.length} matéria(s) e ${model.topicsCount} tópicos para estudar. Importe no Extrato e comece a estudar.`;
  const faqs = buildEditalFaqs(model);
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: `Plano de estudos: ${model.title}`,
      description,
      url: `${SITE_URL}${path}`,
      inLanguage: 'pt-BR',
      isAccessibleForFree: true,
      dateModified: PUBLIC_SEO_LASTMOD,
      offers: { '@type': 'Offer', category: 'Free', price: 0, priceCurrency: 'BRL' },
      provider: { '@type': 'Organization', name: 'Extrato de Estudos', url: SITE_URL },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'online',
        courseWorkload: `PT${REFERENCE_WEEKLY_HOURS}H`,
      },
      teaches: model.subjects.map(subject => subject.name),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Editais', item: `${SITE_URL}/editais` },
        {
          '@type': 'ListItem',
          position: 3,
          name: careerHub.name,
          item: `${SITE_URL}/editais/${careerHub.slug}`,
        },
        { '@type': 'ListItem', position: 4, name: model.title, item: `${SITE_URL}${path}` },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map(faq => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    },
  ];

  const topDistribution = model.distribution.slice(0, 3);
  const topShareSum = Math.min(
    100,
    Math.round(topDistribution.reduce((sum, row) => sum + row.sharePercent, 0) * 10) / 10
  );
  const focusSummary = topDistribution.length
    ? `
    <section class="edital-focus-summary" aria-labelledby="edital-foco-titulo">
      <h2 id="edital-foco-titulo">Onde concentrar o foco nesta prova</h2>
      <p class="note">As ${topDistribution.length} frentes de maior peso somam <strong>${formatNumber(topShareSum)}%</strong> da nota objetiva neste edital verticalizado:</p>
      <ul class="edital-focus-list">
${topDistribution
  .map(
    row =>
      `        <li><strong>${escapeHtml(row.name)}</strong>: ${formatNumber(row.sharePercent)}% da prova (${row.questions} questões · sugestão de ${formatNumber(row.hoursPerWeek)} h/sem em uma rotina de ${REFERENCE_WEEKLY_HOURS} h)</li>`
  )
  .join('\n')}
      </ul>
    </section>`
    : '';

  const distribution = model.distribution.length
    ? `
    <h2 id="distribuicao">Como a prova se divide</h2>
    <p class="note">${escapeHtml(model.sourceLabel)}: ${model.totalQuestions} questões${model.scoringNote ? '. ' + escapeHtml(model.scoringNote) : `, ${formatNumber(model.totalPoints || 0)} pontos.`} As horas sugeridas repartem uma semana de ${REFERENCE_WEEKLY_HOURS} h pelo peso de cada matéria; no app, o plano se ajusta ao seu tempo e ao seu desempenho.</p>
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">Matéria</th><th scope="col" class="num">Questões</th><th scope="col" class="num">Peso</th><th scope="col" class="num">Pontos</th><th scope="col" class="num">% da prova</th><th scope="col" class="num">h/semana</th></tr></thead>
        <tbody>
${model.distribution
  .map(
    row =>
      `          <tr><th scope="row">${escapeHtml(row.name)}</th><td class="num">${row.questions}</td><td class="num">${formatNumber(row.questionWeight)}</td><td class="num">${formatNumber(row.points)}</td><td class="num">${formatNumber(row.sharePercent)}%</td><td class="num">${formatNumber(row.hoursPerWeek)}</td></tr>`
  )
  .join('\n')}
        </tbody>
      </table>
    </div>`
    : `
    <p class="note">Catálogo curado pelo Extrato de Estudos, não um edital oficial: não há distribuição de questões publicada.</p>`;

  const priorityIndices = selectPrioritySubjectIndices(model);
  const subjects = model.subjects
    .map(
      (subject, index) => `    <details${priorityIndices.has(index) ? ' open' : ''}>
      <summary>${escapeHtml(subject.name)} <span class="tag">${subject.topics.length} tópico(s)</span></summary>
      <ul class="topics">
${subject.topics.map(topic => `        <li>${escapeHtml(topic.name)}${topic.incidence ? ` <span class="tag">incidência ${escapeHtml(topic.incidence.toLowerCase())}</span>` : ''}</li>`).join('\n')}
      </ul>
    </details>`
    )
    .join('\n');

  const recommendedToolHref =
    model.distribution.length > 0 && PRESET_ENABLED_TOOL_SLUGS.has(careerHub.recommendedToolSlug)
      ? `/ferramentas/${careerHub.recommendedToolSlug}?edital=${model.id}`
      : `/ferramentas/${careerHub.recommendedToolSlug}`;
  const directTools = model.distribution.length
    ? [
        {
          slug: 'ciclo-de-estudos',
          href: `/ferramentas/ciclo-de-estudos?edital=${model.id}`,
          label: 'Gerar ciclo para este edital',
        },
        {
          slug: 'calculadora-peso-edital',
          href: `/ferramentas/calculadora-peso-edital?edital=${model.id}`,
          label: 'Simular nota ponderada deste edital',
        },
        {
          slug: 'modelo-caderno-de-erros',
          href: `/ferramentas/modelo-caderno-de-erros?edital=${model.id}`,
          label: 'Caderno de erros A4 deste edital',
        },
      ]
    : [
        {
          slug: 'ciclo-de-estudos',
          href: '/ferramentas/ciclo-de-estudos',
          label: 'Gerador de ciclo de estudos',
        },
        {
          slug: 'horas-ate-a-prova',
          href: '/ferramentas/horas-ate-a-prova',
          label: 'Calculadora de horas até a prova',
        },
      ];
  const extraToolLinks = directTools
    .filter(item => item.slug !== careerHub.recommendedToolSlug)
    .map(item => `        <a class="pub-tag" href="${item.href}">${escapeHtml(item.label)}</a>`)
    .join('\n');

  const faqSection = `    <section class="edital-faq" aria-labelledby="edital-faq-titulo">
      <h2 id="edital-faq-titulo">Dúvidas sobre o edital de ${escapeHtml(model.title)}</h2>
${faqs
  .map(
    faq => `      <details>
        <summary>${escapeHtml(faq.question)}</summary>
        <p>${escapeHtml(faq.answer)}</p>
      </details>`
  )
  .join('\n')}
    </section>\n`;

  const relatedEditais = allModels.length ? selectRelatedEditais(model.id, allModels, 6) : [];
  const relatedCards = relatedEditais.length
    ? `      <ul class="edital-related-grid">
${relatedEditais
  .map(
    item =>
      `        <li><a class="pub-card" href="/editais/${item.id}"><span class="pub-card-title">${escapeHtml(item.title)}</span><span class="pub-card-meta">${item.subjects.length} matéria(s) · ${item.topicsCount} tópicos</span></a></li>`
  )
  .join('\n')}
      </ul>`
    : '';

  return `${pageHead(title, description, path, structuredData)}
<body>
${renderPublicHeader('editais')}
  <main class="pub-main">
    <nav class="edital-breadcrumbs" aria-label="Caminho do edital">
      <a class="pub-breadcrumb" href="/editais">Editais</a>
      <span aria-hidden="true">/</span>
      <a class="pub-breadcrumb" href="/editais/${careerHub.slug}">${escapeHtml(careerHub.shortLabel)}</a>
    </nav>
    <div class="pub-hero">
      <p class="pub-pill"><span class="pub-pill-dot" aria-hidden="true"></span>${escapeHtml(careerHub.name)}</p>
      <h1>${escapeHtml(model.title)}</h1>
      <p class="lead">${escapeHtml(model.description)}</p>
      <div class="guide-actions">
        <a class="cta-accent" href="${importHref}" data-edital-import="${model.id}">Importar no Extrato</a>
        <a class="cta-secondary" href="/editais/${careerHub.slug}">Mais em ${escapeHtml(careerHub.shortLabel)}</a>
      </div>
      <p class="note">Edital verticalizado: matérias, pesos e plano de estudos grátis e sem cadastro para começar no Extrato.</p>
    </div>
${focusSummary}${distribution}

    <h2 id="conteudo">Conteúdo: ${model.subjects.length} matéria(s), ${model.topicsCount} tópicos</h2>
${model.subjects.some(subject => subject.topics.some(topic => topic.incidence)) ? '    <p class="note">A incidência é uma estimativa do Extrato a partir de provas anteriores, não um dado da banca.</p>\n' : ''}${subjects}

    <div class="guide-actions">
      <a class="cta-accent" href="${importHref}" data-edital-import="${model.id}">Importar no Extrato</a>
    </div>

${faqSection}    <section class="edital-related-section" aria-labelledby="edital-relacionados-titulo">
      <h2 id="edital-relacionados-titulo">Editais relacionados e próximos passos</h2>
      <div class="edital-hub-links">
        <a class="pub-tag" href="/editais/${careerHub.slug}">Hub: ${escapeHtml(careerHub.name)}</a>
        <a class="pub-tag" href="/guias/${careerHub.recommendedGuideSlug}">Guia: ${escapeHtml(careerHub.recommendedGuideLabel)}</a>
        <a class="pub-tag" href="${recommendedToolHref}">Ferramenta: ${escapeHtml(careerHub.recommendedToolLabel)}</a>
${extraToolLinks}
      </div>
${relatedCards}
    </section>
${renderPublicFooter()}
  </main>
</body>
</html>
`;
}

export function renderEditalCareerHubHtml(
  hub: EditalCareerHub,
  models: readonly EditalPageModel[]
): string {
  const path = `/editais/${hub.slug}`;
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: hub.name,
          description: hub.description,
          url: `${SITE_URL}${path}`,
          inLanguage: 'pt-BR',
          dateModified: PUBLIC_SEO_LASTMOD,
        },
        {
          '@type': 'ItemList',
          itemListElement: models.map((model, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: model.title,
            url: `${SITE_URL}/editais/${model.id}`,
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Editais', item: `${SITE_URL}/editais` },
            { '@type': 'ListItem', position: 3, name: hub.name, item: `${SITE_URL}${path}` },
          ],
        },
      ],
    },
  ];

  const otherHubs = EDITAL_CAREER_HUBS.filter(item => item.slug !== hub.slug);

  return `${pageHead(hub.seoTitle, hub.description, path, structuredData)}
<body>
${renderPublicHeader('editais')}
  <main class="pub-main pub-main--wide">
    <a class="pub-breadcrumb" href="/editais">← Todos os editais</a>
    <div class="pub-hero">
      <p class="pub-pill"><span class="pub-pill-dot" aria-hidden="true"></span>${models.length} editais verticalizados</p>
      <h1>${escapeHtml(hub.name)}</h1>
      <p class="lead">${escapeHtml(hub.lead)}</p>
      <div class="edital-hub-links">
        <a class="pub-tag" href="/guias/${hub.recommendedGuideSlug}">Guia: ${escapeHtml(hub.recommendedGuideLabel)}</a>
        <a class="pub-tag" href="/ferramentas/${hub.recommendedToolSlug}">Ferramenta: ${escapeHtml(hub.recommendedToolLabel)}</a>
      </div>
    </div>

    <ul class="cards">
${models
  .map(
    model =>
      `      <li><a href="/editais/${model.id}">${escapeHtml(model.title)} <span class="tag">${model.subjects.length} matéria(s), ${model.topicsCount} tópicos</span></a></li>`
  )
  .join('\n')}
    </ul>

    <section class="edital-related-section" aria-labelledby="outros-hubs-titulo">
      <h2 id="outros-hubs-titulo">Explorar outras carreiras</h2>
      <div class="edital-hub-links">
${otherHubs.map(other => `        <a class="pub-tag" href="/editais/${other.slug}">${escapeHtml(other.name)}</a>`).join('\n')}
      </div>
    </section>
${renderPublicFooter()}
  </main>
</body>
</html>
`;
}

export function renderEditalIndexHtml(models: readonly EditalPageModel[]): string {
  const description =
    'Editais verticalizados de concursos (Policiais, Tribunais, Bancários, Fiscal, CNU, Petrobras e Administrativos) com matérias, pesos e plano de estudos prontos para importar no Extrato.';
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: models.map((model, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: model.title,
        url: `${SITE_URL}/editais/${model.id}`,
      })),
    },
  ];

  const countsByCareer = new Map<EditalCareerSlug, number>();
  for (const model of models) {
    const slug = careerSlugForEditalId(model.id);
    countsByCareer.set(slug, (countsByCareer.get(slug) || 0) + 1);
  }

  return `${pageHead('Editais de concursos: matérias, pesos e plano de estudos · Extrato de Estudos', description, '/editais', structuredData)}
<body>
${renderPublicHeader('editais')}
  <main class="pub-main pub-main--wide">
    <a class="pub-breadcrumb" href="/">← Página inicial</a>
    <div class="pub-hero">
      <p class="pub-pill"><span class="pub-pill-dot" aria-hidden="true"></span>${models.length} editais verticalizados e gratuitos</p>
      <h1>Editais</h1>
      <p class="lead">Escolha sua carreira ou busque o cargo pelo nome. Cada edital abre pronto para revisar matérias, pesos e montar seu ciclo de estudos no Extrato.</p>
    </div>

    <section aria-labelledby="hubs-carreira-titulo">
      <h2 id="hubs-carreira-titulo">Explorar por carreira</h2>
      <ul class="pub-card-grid">
${EDITAL_CAREER_HUBS.map(hub => {
  const count = countsByCareer.get(hub.slug) || 0;
  return `        <li><a class="pub-card" href="/editais/${hub.slug}"><div class="pub-card-top"><span class="pub-tag">${escapeHtml(hub.shortLabel)}</span><span class="pub-card-meta">${count} editais</span></div><span class="pub-card-title">${escapeHtml(hub.name)}</span><span class="pub-card-desc">${escapeHtml(hub.lead)}</span><span class="pub-card-link">Ver editais da carreira →</span></a></li>`;
}).join('\n')}
      </ul>
    </section>

    <section aria-labelledby="todos-editais-titulo">
      <h2 id="todos-editais-titulo">Todos os editais</h2>
      <div class="edital-search-bar">
        <div class="ui-select-field">
          <label class="ui-select-field__label" for="editalIndexSearch">Buscar concurso, órgão ou cargo</label>
          <input class="ui-input-field__control" type="search" id="editalIndexSearch" placeholder="Ex.: TJSP, PF, Petrobras, CNU, Auditor..." autocomplete="off">
        </div>
        <div class="edital-filter-chips" role="group" aria-label="Filtrar por carreira">
          <button type="button" class="edital-filter-chip" data-edital-career-filter="all" aria-pressed="true">Todas (${models.length})</button>
${EDITAL_CAREER_HUBS.map(hub => {
  const count = countsByCareer.get(hub.slug) || 0;
  return `          <button type="button" class="edital-filter-chip" data-edital-career-filter="${hub.slug}" aria-pressed="false">${escapeHtml(hub.shortLabel)} (${count})</button>`;
}).join('\n')}
        </div>
        <p id="editalIndexCount" class="note" aria-live="polite">${models.length} editais disponíveis</p>
      </div>

      <div id="editalIndexEmpty" class="tool-panel" hidden>
        <p class="note">Nenhum edital encontrado com esse termo na carreira selecionada.</p>
        <div>
          <button type="button" class="tool-btn-secondary" data-edital-filter-reset>Limpar busca</button>
        </div>
      </div>

      <ul class="cards" id="editalIndexList">
${models
  .map(model => {
    const careerSlug = careerSlugForEditalId(model.id);
    const searchIndex = normalizeSearchIndexText(
      `${model.title} ${model.description} ${careerSlug}`
    );
    return `        <li data-career="${careerSlug}" data-search="${escapeHtml(searchIndex)}"><a href="/editais/${model.id}">${escapeHtml(model.title)} <span class="tag">${model.subjects.length} matéria(s), ${model.topicsCount} tópicos</span></a></li>`;
  })
  .join('\n')}
      </ul>
    </section>
${renderPublicFooter()}
  </main>
  <script src="/src/edital-index-search.js" defer></script>
</body>
</html>
`;
}
