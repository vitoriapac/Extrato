import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { EDITAL_PAGE_IDS } from '../../src/domain/exams/edital-page-ids.js';
import { buildEditalPageModel, renderEditalPageHtml } from '../../src/domain/exams/edital-pages.js';
import {
  renderPrivacyPageHtml,
  renderTermsPageHtml,
} from '../../src/domain/seo/public-legal-pages.js';
import { PUBLIC_SEO_LASTMOD, renderSitemapXml } from '../../src/domain/seo/sitemap.js';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const emojiRegex = /\p{Extended_Pictographic}/u;

test('renderSitemapXml gera todas as rotas públicas e editais com lastmod', () => {
  const xml = renderSitemapXml(['bb-escriturario', 'tjsp-escrevente'], '2026-12-05');
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/privacidade<\/loc>/);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/termos<\/loc>/);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/editais\/bb-escriturario<\/loc>/);
  assert.match(xml, /<lastmod>2026-12-05<\/lastmod>/);
});

test('páginas legais estáticas (/privacidade e /termos) têm canonical, OG, JSON-LD válido e zero emojis', () => {
  for (const [html, path] of [
    [renderPrivacyPageHtml(), '/privacidade'],
    [renderTermsPageHtml(), '/termos'],
  ]) {
    assert.match(html, new RegExp(`<link rel="canonical" href="https://extratoestudos\\.com\\.br${path}">`));
    assert.match(html, /property="og:image"/);
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    assert.match(html, /href="\/privacidade"/);
    assert.match(html, /href="\/termos"/);
    assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
    assert.equal(emojiRegex.test(html), false);

    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(
      m => JSON.parse(m[1])
    );
    assert.equal(blocks.length, 1);
    assert.deepEqual(
      blocks[0]['@graph'].map(item => item['@type']),
      ['WebPage', 'BreadcrumbList']
    );
  }
});

test('edital-pages inclui og:image, twitter card e offers gratuito preservando Course e BreadcrumbList', () => {
  const html = renderEditalPageHtml(buildEditalPageModel(EDITAL_PAGE_IDS[0]));
  assert.match(html, /property="og:image" content="https:\/\/extratoestudos\.com\.br\/assets\/landing\/demo-desempenho\.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /href="\/privacidade"/);
  assert.match(html, /href="\/termos"/);

  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m =>
    JSON.parse(m[1])
  );
  assert.deepEqual(blocks.map(b => b['@type']), ['Course', 'BreadcrumbList']);
  assert.equal(blocks[0].dateModified, PUBLIC_SEO_LASTMOD);
  assert.equal(blocks[0].offers.price, 0);
  assert.equal(blocks[0].offers.priceCurrency, 'BRL');
});

test('ajuda.html e robots.txt trazem metadados SEO e diretivas explícitas de busca/IA', () => {
  const ajuda = read('ajuda.html');
  assert.match(ajuda, /<link rel="canonical" href="https:\/\/extratoestudos\.com\.br\/ajuda">/);
  assert.match(ajuda, /property="og:image"/);
  assert.match(ajuda, /href="\/privacidade"/);
  assert.match(ajuda, /href="\/termos"/);
  const ajudaJson = [...ajuda.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    m => JSON.parse(m[1])
  );
  assert.equal(ajudaJson.length, 1);
  assert.deepEqual(ajudaJson[0]['@graph'].map(item => item['@type']), ['WebPage', 'BreadcrumbList']);

  const robots = read('robots.txt');
  assert.match(robots, /User-agent: OAI-SearchBot/);
  assert.match(robots, /User-agent: PerplexityBot/);
  assert.match(robots, /User-agent: Claude-SearchBot/);
  assert.match(robots, /Disallow: \/analytics/);
  assert.match(robots, /Sitemap: https:\/\/extratoestudos\.com\.br\/sitemap\.xml/);
});

test('buildProductionDist empacota privacidade.html, termos.html, sitemap.xml e headers de cache', async () => {
  const { buildProductionDist } = await import('../../scripts/build-prod.mjs');
  const out = await mkdtemp(join(tmpdir(), 'seo-dist-'));
  try {
    await buildProductionDist({ outDir: out, compile: false });
    const headers = await readFile(join(out, '_headers'), 'utf8');
    assert.match(headers, /\/assets\/\*/);
    assert.match(headers, /\/icons\/\*/);
    assert.match(headers, /stale-while-revalidate/);

    const priv = await readFile(join(out, 'privacidade.html'), 'utf8');
    const terms = await readFile(join(out, 'termos.html'), 'utf8');
    const sitemap = await readFile(join(out, 'sitemap.xml'), 'utf8');
    assert.match(priv, /Política de Privacidade/);
    assert.match(terms, /Termos e Condições de Uso/);
    assert.match(sitemap, /\/privacidade/);
    assert.match(sitemap, /\/termos/);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('landing.html contém SSR pré-renderizado, tabela comparativa, preloads de fonte e Schema completo', () => {
  const landingHtml = read('landing.html');
  assert.match(landingHtml, /<link rel="preload" href="\/fonts\/ibm-plex-sans-latin-400-normal\.woff2"/);
  assert.match(landingHtml, /<link rel="preload" href="\/fonts\/fraunces-latin-opsz-normal\.woff2"/);
  assert.match(landingHtml, /Seu estudo merece/);
  assert.match(landingHtml, /Comparativo Gratuito vs\. Pro/);
  assert.match(landingHtml, /fetchpriority="high"/);
  assert.match(landingHtml, /href="\/privacidade"/);
  assert.match(landingHtml, /href="\/termos"/);

  const ld = JSON.parse(
    landingHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}'
  );
  assert.deepEqual(
    ld['@graph'].map(item => item['@type']),
    ['Organization', 'WebSite', 'SoftwareApplication', 'FAQPage']
  );
  assert.equal(ld['@graph'][2].offers.length, 3);
});
