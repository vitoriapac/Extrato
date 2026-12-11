import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { EDITAL_CAREER_SLUGS } from '../../src/domain/exams/edital-careers.js';
import { EDITAL_PAGE_IDS } from '../../src/domain/exams/edital-page-ids.js';
import { buildEditalPageModel, renderEditalPageHtml } from '../../src/domain/exams/edital-pages.js';
import {
  GUIDE_PAGES,
  GUIDE_PAGE_SLUGS,
  getGuidePageBySlug,
  renderGuideIndexHtml,
  renderGuidePageHtml,
} from '../../src/domain/seo/guide-pages.js';
import { renderLlmsTxt } from '../../src/domain/seo/llms-txt.js';
import {
  renderPrivacyPageHtml,
  renderTermsPageHtml,
} from '../../src/domain/seo/public-legal-pages.js';
import { PUBLIC_SEO_LASTMOD, renderSitemapXml } from '../../src/domain/seo/sitemap.js';
import { buildIndexNowPayload, extractSitemapUrls } from '../../scripts/submit-indexnow.mjs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const emojiRegex = /\p{Extended_Pictographic}/u;

test('renderSitemapXml gera todas as rotas públicas, guias e editais com lastmod', () => {
  const xml = renderSitemapXml(['bb-escriturario', 'tjsp-escrevente'], '2026-12-05', [
    'como-montar-ciclo-de-estudos',
  ]);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/privacidade<\/loc>/);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/termos<\/loc>/);
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/guias<\/loc>/);
  assert.match(
    xml,
    /<loc>https:\/\/extratoestudos\.com\.br\/guias\/como-montar-ciclo-de-estudos<\/loc>/
  );
  assert.match(xml, /<loc>https:\/\/extratoestudos\.com\.br\/editais\/bb-escriturario<\/loc>/);
  assert.doesNotMatch(xml, /<loc>https:\/\/extratoestudos\.com\.br\/app<\/loc>/);
  assert.match(xml, /<lastmod>2026-12-05<\/lastmod>/);
});

test('páginas legais estáticas (/privacidade e /termos) têm canonical, OG, JSON-LD válido e zero emojis', () => {
  for (const [html, path] of [
    [renderPrivacyPageHtml(), '/privacidade'],
    [renderTermsPageHtml(), '/termos'],
  ]) {
    assert.match(
      html,
      new RegExp(`<link rel="canonical" href="https://extratoestudos\\.com\\.br${path}">`)
    );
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

test('edital-pages inclui og:image dedicado, twitter card, offers gratuito e FAQPage', () => {
  const html = renderEditalPageHtml(buildEditalPageModel(EDITAL_PAGE_IDS[0]));
  assert.match(
    html,
    /property="og:image" content="https:\/\/extratoestudos\.com\.br\/assets\/og\/og-editais\.png"/
  );
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /href="\/privacidade"/);
  assert.match(html, /href="\/termos"/);

  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(
    m => JSON.parse(m[1])
  );
  assert.deepEqual(
    blocks.map(b => b['@type']),
    ['Course', 'BreadcrumbList', 'FAQPage']
  );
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
  const ajudaJson = [
    ...ajuda.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].map(m => JSON.parse(m[1]));
  assert.equal(ajudaJson.length, 1);
  assert.deepEqual(
    ajudaJson[0]['@graph'].map(item => item['@type']),
    ['WebPage', 'BreadcrumbList']
  );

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
    const guidesHub = await readFile(join(out, 'guias.html'), 'utf8');
    const sitemap = await readFile(join(out, 'sitemap.xml'), 'utf8');
    const llmsTxt = await readFile(join(out, 'llms.txt'), 'utf8');
    const ogEditais = await readFile(join(out, 'assets', 'og', 'og-editais.png'));
    const policialHub = await readFile(join(out, 'editais', 'policiais.html'), 'utf8');
    const searchScript = await readFile(join(out, 'src', 'edital-index-search.js'), 'utf8');
    assert.match(priv, /Política de Privacidade/);
    assert.match(terms, /Termos e Condições de Uso/);
    assert.match(guidesHub, /Guias práticos e comparativos/);
    assert.match(policialHub, /Carreiras Policiais/);
    assert.match(llmsTxt, /# Extrato de Estudos/);
    assert.ok(ogEditais.length > 1000);
    assert.match(searchScript, /editalIndexSearch/);
    assert.doesNotMatch(sitemap, /<loc>https:\/\/extratoestudos\.com\.br\/app<\/loc>/);
    assert.match(sitemap, /\/editais\/policiais<\/loc>/);
    assert.match(sitemap, /\/editais\/exames-nacionais<\/loc>/);
    assert.match(sitemap, /\/ferramentas\/simulador-revisao-espacada<\/loc>/);
    assert.match(sitemap, /\/privacidade/);
    assert.match(sitemap, /\/termos/);
    assert.match(sitemap, /\/guias<\/loc>/);
    for (const slug of GUIDE_PAGE_SLUGS) {
      const guideHtml = await readFile(join(out, 'guias', `${slug}.html`), 'utf8');
      assert.match(guideHtml, new RegExp(`https://extratoestudos\\.com\\.br/guias/${slug}`));
      assert.match(sitemap, new RegExp(`/guias/${slug}</loc>`));
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('landing.html contém SSR pré-renderizado, tabela comparativa, preloads de fonte e Schema completo', () => {
  const landingHtml = read('landing.html');
  assert.match(
    landingHtml,
    /<link rel="preload" href="\/fonts\/ibm-plex-sans-latin-400-normal\.woff2"/
  );
  assert.match(
    landingHtml,
    /<link rel="preload" href="\/fonts\/fraunces-latin-opsz-normal\.woff2"/
  );
  assert.match(landingHtml, /Seu estudo merece/);
  assert.match(landingHtml, /Comparativo Gratuito vs\. Pro/);
  assert.match(landingHtml, /Comece direto por um concurso/);
  assert.match(landingHtml, /href="\/editais\/bb-escriturario"/);
  assert.match(landingHtml, /href="\/editais\/caixa-tbn"/);
  assert.match(landingHtml, /href="\/editais\/inss-tecnico"/);
  assert.match(landingHtml, /href="\/editais\/pf-agente-policia"/);
  assert.match(landingHtml, /fetchpriority="high"/);
  assert.match(landingHtml, /\/assets\/landing\/demo-proxima-acao\.webp/);
  assert.match(landingHtml, /href="\/guias"/);
  assert.match(landingHtml, /href="\/privacidade"/);
  assert.match(landingHtml, /href="\/termos"/);

  const ld = JSON.parse(
    landingHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}'
  );
  assert.deepEqual(
    ld['@graph'].map(item => item['@type']),
    ['Organization', 'WebSite', 'SoftwareApplication', 'FAQPage']
  );
  assert.equal(ld['@graph'][2].offers.length, 4);
});

test('guias práticos (/guias e /guias/<slug>) têm SEO, JSON-LD válido, zero emojis e links válidos', () => {
  assert.equal(GUIDE_PAGES.length, 10);
  assert.equal(getGuidePageBySlug('inexistente'), null);

  const hubHtml = renderGuideIndexHtml();
  assert.match(hubHtml, /<link rel="canonical" href="https:\/\/extratoestudos\.com\.br\/guias">/);
  assert.match(hubHtml, /property="og:type" content="website"/);
  assert.doesNotMatch(hubHtml, /<script(?! type="application\/ld\+json")/);
  assert.equal(emojiRegex.test(hubHtml), false);

  const hubBlocks = [
    ...hubHtml.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs),
  ].map(m => JSON.parse(m[1]));
  assert.equal(hubBlocks.length, 1);
  assert.deepEqual(
    hubBlocks[0]['@graph'].map(item => item['@type']),
    ['CollectionPage', 'ItemList', 'BreadcrumbList']
  );

  for (const guide of GUIDE_PAGES) {
    assert.ok(getGuidePageBySlug(guide.slug));
    const html = renderGuidePageHtml(guide);
    assert.match(
      html,
      new RegExp(
        `<link rel="canonical" href="https://extratoestudos\\.com\\.br/guias/${guide.slug}">`
      )
    );
    assert.match(html, /property="og:type" content="article"/);
    assert.match(html, /property="og:image"/);
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
    assert.equal(emojiRegex.test(html), false);
    assert.match(html, /href="\/guias"/);

    for (const match of html.matchAll(/href="\/editais\/([a-z0-9-]+)"/g)) {
      const target = match[1];
      assert.ok(
        EDITAL_PAGE_IDS.includes(/** @type {any} */ (target)) ||
          EDITAL_CAREER_SLUGS.includes(/** @type {any} */ (target)),
        `Edital ou hub inexistente citado em ${guide.slug}: ${target}`
      );
    }
    for (const match of html.matchAll(/href="\/guias\/([a-z0-9-]+)"/g)) {
      assert.ok(
        GUIDE_PAGE_SLUGS.includes(/** @type {any} */ (match[1])),
        `Guia inexistente citado em ${guide.slug}: ${match[1]}`
      );
    }

    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(
      m => JSON.parse(m[1])
    );
    assert.equal(blocks.length, 1);
    assert.deepEqual(
      blocks[0]['@graph'].map(item => item['@type']),
      ['Article', 'BreadcrumbList', 'FAQPage']
    );
    assert.ok(blocks[0]['@graph'][2].mainEntity.length >= 3);
  }

  const trickyHtml = renderGuidePageHtml({
    ...GUIDE_PAGES[0],
    title: '</script><b>x</b>',
  });
  assert.doesNotMatch(trickyHtml, /<b>x<\/b>/);
  assert.ok(trickyHtml.includes('\\u003c/script>'));
});

test('sitemap.xml gerado no projeto e páginas públicas incluem /guias', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /<loc>https:\/\/extratoestudos\.com\.br\/guias<\/loc>/);
  for (const slug of GUIDE_PAGE_SLUGS) {
    assert.match(sitemap, new RegExp(`<loc>https://extratoestudos\\.com\\.br/guias/${slug}</loc>`));
  }
  assert.match(read('ajuda.html'), /href="\/guias"/);
  assert.match(read('robots.txt'), /llms\.txt/);
});

test('renderLlmsTxt e script IndexNow geram saída limpa, atualizada e sem emojis', () => {
  const llms = renderLlmsTxt({ editalCount: EDITAL_PAGE_IDS.length });
  assert.equal(emojiRegex.test(llms), false);
  assert.match(llms, /Plano Pro Semestral: R\$ 99,90/);
  assert.match(llms, /\/editais\/exames-nacionais/);
  assert.match(llms, /\/ferramentas\/simulador-revisao-espacada/);
  assert.match(llms, /\/guias\/como-estudar-banca-cebraspe/);

  const xml = renderSitemapXml(['bb-escriturario'], PUBLIC_SEO_LASTMOD, GUIDE_PAGE_SLUGS);
  const urls = extractSitemapUrls(xml);
  assert.ok(urls.includes('https://extratoestudos.com.br/'));
  assert.ok(urls.includes('https://extratoestudos.com.br/editais/bb-escriturario'));

  const payload = buildIndexNowPayload({ key: 'chave-teste-123', urls });
  assert.equal(payload.host, 'extratoestudos.com.br');
  assert.equal(payload.keyLocation, 'https://extratoestudos.com.br/chave-teste-123.txt');
  assert.equal(payload.urlList.length, urls.length);
});
