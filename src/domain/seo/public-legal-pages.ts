/**
 * Páginas estáticas públicas de Privacidade (/privacidade) e Termos (/termos),
 * geradas deterministicamente a partir da fonte única em legal-documents.ts.
 */

import {
  LEGAL_METADATA,
  PRIVACY_POLICY,
  TERMS_OF_SERVICE,
  USER_RIGHTS_LGPD,
  type LegalDocument,
} from '../legal/legal-documents.js';
import { PUBLIC_SEO_LASTMOD, SITE_URL } from './sitemap.js';

const OG_IMAGE_URL = `${SITE_URL}/assets/landing/demo-desempenho.png`;

const escapeHtml = (value: unknown): string =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const jsonLd = (value: unknown): string =>
  JSON.stringify(value).replaceAll('<', '\\u003c');

function renderLegalHead(options: {
  title: string;
  description: string;
  path: string;
  breadcrumbName: string;
}): string {
  const canonical = `${SITE_URL}${options.path}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: options.title,
        description: options.description,
        url: canonical,
        inLanguage: 'pt-BR',
        dateModified: PUBLIC_SEO_LASTMOD,
        isPartOf: {
          '@type': 'WebSite',
          name: 'Extrato de Estudos',
          url: `${SITE_URL}/`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: options.breadcrumbName, item: canonical },
        ],
      },
    ],
  };

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.title)}</title>
  <meta name="description" content="${escapeHtml(options.description)}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="Extrato de Estudos">
  <meta property="og:title" content="${escapeHtml(options.title)}">
  <meta property="og:description" content="${escapeHtml(options.description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${OG_IMAGE_URL}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(options.title)}">
  <meta name="twitter:description" content="${escapeHtml(options.description)}">
  <meta name="twitter:image" content="${OG_IMAGE_URL}">
  <link rel="icon" type="image/svg+xml" href="/icons/app-icon.svg">
  <link rel="stylesheet" href="/styles/fonts.css">
  <link rel="stylesheet" href="/styles/tokens.css">
  <link rel="stylesheet" href="/styles/public-pages.css">
  <script type="application/ld+json">${jsonLd(structuredData)}</script>
</head>`;
}

function renderDocumentSections(doc: LegalDocument): string {
  return doc.sections
    .map(
      section => `    <section aria-labelledby="${escapeHtml(section.id)}">
      <h2 id="${escapeHtml(section.id)}">${escapeHtml(section.title)}</h2>
      <p class="note">${escapeHtml(section.simpleSummary)}</p>
${section.content.map(p => `      <p>${escapeHtml(p)}</p>`).join('\n')}
    </section>`
    )
    .join('\n');
}

const LEGAL_FOOTER = `    <footer>
      <a href="/">Página inicial</a>
      <a href="/editais">Editais</a>
      <a href="/guias">Guias</a>
      <a href="/ferramentas">Ferramentas</a>
      <a href="/ajuda">Ajuda</a>
      <a href="/privacidade">Privacidade</a>
      <a href="/termos">Termos</a>
      <a href="/app">Abrir aplicativo</a>
    </footer>`;

/**
 * Renderiza a página estática pública /privacidade combinando Política de Privacidade e Direitos LGPD.
 */
export function renderPrivacyPageHtml(): string {
  const title = 'Política de Privacidade e LGPD · Extrato de Estudos';
  const description =
    'Arquitetura Privacy-by-Design, dados locais no navegador no plano Gratuito, proteção por RLS e criptografia na nuvem Pro, e direitos do titular (LGPD).';

  return `${renderLegalHead({
    title,
    description,
    path: '/privacidade',
    breadcrumbName: 'Privacidade',
  })}
<body>
  <main>
    <a class="back" href="/">← Página inicial</a>
    <h1>${escapeHtml(PRIVACY_POLICY.title)}</h1>
    <p class="lead">${escapeHtml(PRIVACY_POLICY.subtitle)}</p>
    <p class="note">Versão ${escapeHtml(PRIVACY_POLICY.version)} · Atualizado em ${escapeHtml(PRIVACY_POLICY.lastUpdated)} · Controlador: ${escapeHtml(LEGAL_METADATA.companyName)} (CNPJ ${escapeHtml(LEGAL_METADATA.cnpj)}).</p>
    <p class="note">Encarregado pelo Tratamento de Dados (DPO): <a href="mailto:${escapeHtml(LEGAL_METADATA.dpoEmail)}">${escapeHtml(LEGAL_METADATA.dpoEmail)}</a>.</p>
${renderDocumentSections(PRIVACY_POLICY)}
    <h2 id="direitos-lgpd">${escapeHtml(USER_RIGHTS_LGPD.title)}</h2>
    <p class="note">${escapeHtml(USER_RIGHTS_LGPD.subtitle)}</p>
${renderDocumentSections(USER_RIGHTS_LGPD)}
${LEGAL_FOOTER}
  </main>
</body>
</html>
`;
}

/**
 * Renderiza a página estática pública /termos com os Termos e Condições de Uso (CDC).
 */
export function renderTermsPageHtml(): string {
  const title = 'Termos de Uso e Garantias · Extrato de Estudos';
  const description =
    'Termos de Uso do Extrato de Estudos: licença individual, faturamento via PIX e cartão, garantia de arrependimento em 7 dias (CDC) e garantia Local-First.';

  return `${renderLegalHead({
    title,
    description,
    path: '/termos',
    breadcrumbName: 'Termos de Uso',
  })}
<body>
  <main>
    <a class="back" href="/">← Página inicial</a>
    <h1>${escapeHtml(TERMS_OF_SERVICE.title)}</h1>
    <p class="lead">${escapeHtml(TERMS_OF_SERVICE.subtitle)}</p>
    <p class="note">Versão ${escapeHtml(TERMS_OF_SERVICE.version)} · Atualizado em ${escapeHtml(TERMS_OF_SERVICE.lastUpdated)} · Operado por ${escapeHtml(LEGAL_METADATA.companyName)} (CNPJ ${escapeHtml(LEGAL_METADATA.cnpj)}).</p>
    <p class="note">Dúvidas e suporte: <a href="mailto:${escapeHtml(LEGAL_METADATA.supportEmail)}">${escapeHtml(LEGAL_METADATA.supportEmail)}</a>.</p>
${renderDocumentSections(TERMS_OF_SERVICE)}
${LEGAL_FOOTER}
  </main>
</body>
</html>
`;
}
