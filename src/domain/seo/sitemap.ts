/**
 * Gerador puro e determinístico de sitemap.xml para rotas públicas indexáveis.
 */

export const SITE_URL = 'https://extratoestudos.com.br';
export const PUBLIC_SEO_LASTMOD = '2026-12-05';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Monta o sitemap.xml completo unindo páginas institucionais, ajuda, documentos legais, ferramentas, guias e editais.
 */
export function renderSitemapXml(
  editalIds: readonly string[],
  lastmod = PUBLIC_SEO_LASTMOD,
  guideSlugs: readonly string[] = [],
  toolSlugs: readonly string[] = [],
  editalCareerSlugs: readonly string[] = []
): string {
  const staticPaths = ['/', '/app', '/ajuda', '/privacidade', '/termos', '/editais'];
  const toolPaths = toolSlugs.length ? ['/ferramentas', ...toolSlugs.map(slug => `/ferramentas/${slug}`)] : [];
  const guidePaths = guideSlugs.length ? ['/guias', ...guideSlugs.map(slug => `/guias/${slug}`)] : [];
  const careerPaths = editalCareerSlugs.map(slug => `/editais/${slug}`);
  const editalPaths = editalIds.map(id => `/editais/${id}`);
  const allPaths = [...staticPaths, ...toolPaths, ...guidePaths, ...careerPaths, ...editalPaths];

  const entries = allPaths
    .map(
      path => `  <url>
    <loc>${escapeXml(`${SITE_URL}${path}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
