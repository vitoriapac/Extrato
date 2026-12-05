/**
 * Páginas públicas de editais (PLANO-EVOLUCAO-SAAS 4.1): geradas no build, uma por preset
 * que o app importa de verdade. Puro: devolve modelo e HTML; quem grava é scripts/build-edital-pages.mjs.
 */
import { EXAM_PRESETS } from './exam-presets.js';
import { EXAM_PROFILES } from './exam-profiles.js';
import { EXAM_SOURCES } from './exam-constants.js';
import { PUBLIC_SEO_LASTMOD } from '../seo/sitemap.js';
import type { EditalPageId } from './edital-page-ids.js';

export { EDITAL_PAGE_IDS, editalPageIdFromSearch, type EditalPageId } from './edital-page-ids.js';

export const SITE_URL = 'https://extratoestudos.com.br';
const OG_IMAGE_URL = `${SITE_URL}/assets/landing/demo-desempenho.png`;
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
        disciplines: Record<string, { questions: number; questionWeight: number; totalPoints: number }>;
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
          hoursPerWeek: Math.round((row.totalPoints / profile.totalObjectivePoints) * REFERENCE_WEEKLY_HOURS * 2) / 2,
        }))
        .sort((a, b) => b.points - a.points)
    : [];
  const subjects = preset.subjects.map(subject => ({
    name: (subject as { name?: string }).name || '',
    // Incidência do próprio concurso: tópicos compartilhados não herdam a estimativa de outra prova.
    topics: (subject.topics as { name: string; examMetrics?: Record<string, { incidenceLevel?: string }> }[]).map(topic => ({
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

function pageHead(title: string, description: string, path: string, structuredData: unknown[]): string {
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

const FOOTER = `    <footer>
      <a href="/">Página inicial</a>
      <a href="/editais">Editais</a>
      <a href="/guias">Guias</a>
      <a href="/ferramentas">Ferramentas</a>
      <a href="/ajuda">Ajuda</a>
      <a href="/privacidade">Privacidade</a>
      <a href="/termos">Termos</a>
    </footer>`;

export function renderEditalPageHtml(model: EditalPageModel): string {
  const path = `/editais/${model.id}`;
  const importHref = `/app?edital=${model.id}`;
  const title = `${model.title}: matérias, pesos e plano de estudos · Extrato de Estudos`;
  const description = model.totalQuestions
    ? `${model.title}: ${model.totalQuestions} questões, peso de cada matéria, horas sugeridas por semana e ${model.topicsCount} tópicos. Importe o edital no Extrato e comece a estudar.`
    : `${model.title}: ${model.subjects.length} matéria(s) e ${model.topicsCount} tópicos para estudar. Importe no Extrato e comece a estudar.`;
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
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: `PT${REFERENCE_WEEKLY_HOURS}H` },
      teaches: model.subjects.map(subject => subject.name),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Editais', item: `${SITE_URL}/editais` },
        { '@type': 'ListItem', position: 3, name: model.title, item: `${SITE_URL}${path}` },
      ],
    },
  ];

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

  const subjects = model.subjects
    .map(
      subject => `    <details>
      <summary>${escapeHtml(subject.name)} <span class="tag">${subject.topics.length} tópico(s)</span></summary>
      <ul class="topics">
${subject.topics.map(topic => `        <li>${escapeHtml(topic.name)}${topic.incidence ? ` <span class="tag">incidência ${escapeHtml(topic.incidence.toLowerCase())}</span>` : ''}</li>`).join('\n')}
      </ul>
    </details>`
    )
    .join('\n');

  return `${pageHead(title, description, path, structuredData)}
<body>
  <main>
    <a class="back" href="/editais">← Todos os editais</a>
    <h1>${escapeHtml(model.title)}</h1>
    <p class="lead">${escapeHtml(model.description)}</p>
    <a class="cta" href="${importHref}" data-edital-import="${model.id}">Importar no Extrato</a>
    <p class="note">Grátis e sem cadastro: o app abre com as matérias deste edital prontas para revisar e montar o seu plano.</p>
${distribution}

    <h2 id="conteudo">Conteúdo: ${model.subjects.length} matéria(s), ${model.topicsCount} tópicos</h2>
${model.subjects.some(subject => subject.topics.some(topic => topic.incidence)) ? '    <p class="note">A incidência é uma estimativa do Extrato a partir de provas anteriores, não um dado da banca.</p>\n' : ''}${subjects}

    <a class="cta" href="${importHref}" data-edital-import="${model.id}">Importar no Extrato</a>
${FOOTER}
  </main>
</body>
</html>
`;
}

export function renderEditalIndexHtml(models: EditalPageModel[]): string {
  const description = `Editais de concursos com matérias, pesos e plano de estudos prontos para importar no Extrato: ${models.map(model => model.title).join(', ')}.`;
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
  return `${pageHead('Editais de concursos: matérias, pesos e plano de estudos · Extrato de Estudos', description, '/editais', structuredData)}
<body>
  <main>
    <a class="back" href="/">← Página inicial</a>
    <h1>Editais</h1>
    <p class="lead">Matérias, pesos e tópicos de cada concurso, prontos para virar um plano de estudos no Extrato.</p>
    <ul class="cards">
${models.map(model => `      <li><a href="/editais/${model.id}">${escapeHtml(model.title)} <span class="tag">${model.subjects.length} matéria(s), ${model.topicsCount} tópicos</span></a></li>`).join('\n')}
    </ul>
${FOOTER}
  </main>
</body>
</html>
`;
}
