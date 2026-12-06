/**
 * Gerador puro e determinístico de sitemap.xml para rotas públicas indexáveis.
 */

export const SITE_URL = 'https://extratoestudos.com.br';
export const PUBLIC_SEO_LASTMOD = '2026-12-06';

export interface SitemapLastmodOptions {
  default: string;
  static?: string;
  tools?: string;
  guides?: string;
  careers?: string;
  editais?: string;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildUrlEntries(paths: readonly string[], lastmod: string): string[] {
  return paths.map(
    path => `  <url>
    <loc>${escapeXml(`${SITE_URL}${path}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
  </url>`
  );
}

/**
 * Monta o sitemap.xml completo unindo páginas institucionais, ajuda, documentos legais, ferramentas, guias e editais.
 * O shell autenticado `/app` fica de fora para não competir com `/` na indexação.
 */
export function renderSitemapXml(
  editalIds: readonly string[],
  lastmod: string | SitemapLastmodOptions = PUBLIC_SEO_LASTMOD,
  guideSlugs: readonly string[] = [],
  toolSlugs: readonly string[] = [],
  editalCareerSlugs: readonly string[] = []
): string {
  const dates: SitemapLastmodOptions =
    typeof lastmod === 'string' ? { default: lastmod } : lastmod;
  const staticPaths = ['/', '/ajuda', '/privacidade', '/termos', '/editais'];
  const toolPaths = toolSlugs.length
    ? ['/ferramentas', ...toolSlugs.map(slug => `/ferramentas/${slug}`)]
    : [];
  const guidePaths = guideSlugs.length
    ? ['/guias', ...guideSlugs.map(slug => `/guias/${slug}`)]
    : [];
  const careerPaths = editalCareerSlugs.map(slug => `/editais/${slug}`);
  const editalPaths = editalIds.map(id => `/editais/${id}`);

  const entries = [
    ...buildUrlEntries(staticPaths, dates.static || dates.default),
    ...buildUrlEntries(toolPaths, dates.tools || dates.default),
    ...buildUrlEntries(guidePaths, dates.guides || dates.default),
    ...buildUrlEntries(careerPaths, dates.careers || dates.default),
    ...buildUrlEntries(editalPaths, dates.editais || dates.default),
  ].join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
