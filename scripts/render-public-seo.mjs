/**
 * Gera em tempo de build os artefatos estáticos de SEO público:
 * - SSR da landing page (`src/landing.tsx`)
 * - Páginas estáticas de Privacidade (`/privacidade`) e Termos (`/termos`)
 * - `sitemap.xml` sincronizado com `EDITAL_PAGE_IDS`
 */
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { EDITAL_PAGE_IDS } from '../src/domain/exams/edital-page-ids.ts';
import {
  renderPrivacyPageHtml,
  renderTermsPageHtml,
} from '../src/domain/seo/public-legal-pages.ts';
import { renderSitemapXml } from '../src/domain/seo/sitemap.ts';
import { LandingPage } from '../src/landing.tsx';

const payload = {
  landingSsrHtml: renderToString(h(LandingPage, {})),
  privacyHtml: renderPrivacyPageHtml(),
  termsHtml: renderTermsPageHtml(),
  sitemapXml: renderSitemapXml(EDITAL_PAGE_IDS),
};

process.stdout.write(JSON.stringify(payload));
