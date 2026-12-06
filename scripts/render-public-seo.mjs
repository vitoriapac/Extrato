/**
 * Gera em tempo de build os artefatos estáticos de SEO público:
 * - SSR da landing page (`src/landing.tsx`)
 * - Páginas estáticas de Privacidade (`/privacidade`) e Termos (`/termos`)
 * - `sitemap.xml` sincronizado com `EDITAL_PAGE_IDS`
 */
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { EDITAL_PAGE_IDS } from '../src/domain/exams/edital-page-ids.ts';
import { EDITAL_CAREER_SLUGS } from '../src/domain/exams/edital-careers.ts';
import { GUIDE_PAGE_SLUGS } from '../src/domain/seo/guide-pages.ts';
import { renderLlmsTxt } from '../src/domain/seo/llms-txt.ts';
import { TOOL_PAGE_SLUGS } from '../src/domain/tools/tool-slugs.ts';
import {
  renderPrivacyPageHtml,
  renderTermsPageHtml,
} from '../src/domain/seo/public-legal-pages.ts';
import { PUBLIC_SEO_LASTMOD, renderSitemapXml } from '../src/domain/seo/sitemap.ts';
import { LandingPage } from '../src/landing.tsx';

const payload = {
  landingSsrHtml: renderToString(h(LandingPage, {})),
  privacyHtml: renderPrivacyPageHtml(),
  termsHtml: renderTermsPageHtml(),
  llmsTxt: renderLlmsTxt({ editalCount: EDITAL_PAGE_IDS.length }),
  sitemapXml: renderSitemapXml(
    EDITAL_PAGE_IDS,
    PUBLIC_SEO_LASTMOD,
    GUIDE_PAGE_SLUGS,
    TOOL_PAGE_SLUGS,
    EDITAL_CAREER_SLUGS
  ),
};

process.stdout.write(JSON.stringify(payload));
