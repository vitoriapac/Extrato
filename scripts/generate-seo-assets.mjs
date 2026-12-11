/**
 * Gera imagens OG dedicadas (assets/og/*.png, 1200x630) e versões WebP
 * otimizadas das capturas da landing (assets/landing/*.webp) via Chromium.
 * Uso: node scripts/generate-seo-assets.mjs
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ogDir = resolve(projectRoot, 'assets', 'og');
const landingDir = resolve(projectRoot, 'assets', 'landing');

const OG_CARDS = [
  {
    file: 'og-editais.png',
    pill: 'Catálogo público · 226 editais verticalizados',
    title: 'Editais verticalizados com pesos, tópicos e plano de estudos',
    subtitle:
      'Confira a distribuição da banca, veja onde concentrar o foco e importe no Extrato grátis.',
    badges: ['8 carreiras', 'Distribuição oficial', 'Importação em 1 clique'],
  },
  {
    file: 'og-ferramentas.png',
    pill: 'Calculadoras gratuitas · Sem cadastro',
    title: 'Ferramentas gratuitas para planejar seu concurso',
    subtitle:
      'Ciclo de estudos ponderado, horas até a prova, nota líquida Cebraspe, SM-2 e folha A4.',
    badges: ['8 ferramentas', 'Resultado imediato', 'Handoff para o app'],
  },
  {
    file: 'og-guias.png',
    pill: 'Guias práticos e comparativos',
    title: 'Estratégias objetivas de ciclo, revisão SM-2 e bancas',
    subtitle:
      'Passo a passo calculado para montar rotina, dominar o Cebraspe/FGV/FCC e evitar atrasos.',
    badges: ['Sem fórmulas mágicas', 'Comparativos honestos', 'Checklist acionável'],
  },
];

const LANDING_PNGS = [
  'demo-proxima-acao.png',
  'demo-previa-recuperacao.png',
  'demo-execucao-hoje.png',
  'demo-desempenho.png',
];

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildOgHtml(card, fontsCss) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <style>
    ${fontsCss}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 1200px;
      height: 630px;
      overflow: hidden;
      background: #17281e;
      color: #f8f6f0;
      font-family: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
    }
    .canvas {
      position: relative;
      width: 100%;
      height: 100%;
      padding: 58px 68px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background:
        radial-gradient(circle at 88% 18%, rgba(224, 90, 43, 0.24) 0%, rgba(224, 90, 43, 0) 45%),
        radial-gradient(circle at 12% 85%, rgba(92, 163, 120, 0.22) 0%, rgba(92, 163, 120, 0) 50%),
        linear-gradient(140deg, #17281e 0%, #1f3528 60%, #16241b 100%);
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 24px;
      font-weight: 600;
      letter-spacing: -0.02em;
      color: #f8f6f0;
    }
    .brand-mark {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #e05a2b;
      display: grid;
      place-items: center;
      font-weight: 700;
      color: #fff;
      font-size: 20px;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 18px;
      border-radius: 999px;
      border: 1px solid rgba(248, 246, 240, 0.22);
      background: rgba(248, 246, 240, 0.08);
      font-size: 18px;
      font-weight: 500;
      color: #e9e4d8;
    }
    .pill-dot {
      width: 10px;
      height: 10px;
      border-radius: 999px;
      background: #e05a2b;
    }
    .center {
      max-width: 1020px;
    }
    h1 {
      margin: 0 0 22px;
      font-family: 'Fraunces', Georgia, serif;
      font-size: 56px;
      line-height: 1.08;
      letter-spacing: -0.025em;
      font-weight: 600;
      color: #ffffff;
    }
    p {
      margin: 0;
      font-size: 26px;
      line-height: 1.38;
      color: #d6ddd8;
      max-width: 920px;
    }
    .bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 1px solid rgba(248, 246, 240, 0.16);
      padding-top: 24px;
    }
    .badges {
      display: flex;
      gap: 14px;
    }
    .badge {
      padding: 8px 16px;
      border-radius: 10px;
      background: rgba(248, 246, 240, 0.1);
      border: 1px solid rgba(248, 246, 240, 0.18);
      font-size: 18px;
      font-weight: 600;
      color: #f8f6f0;
    }
    .domain {
      font-size: 20px;
      font-weight: 500;
      color: #f0b29b;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div class="top">
      <div class="brand">
        <div class="brand-mark">E</div>
        <span>Extrato de Estudos</span>
      </div>
      <div class="pill">
        <span class="pill-dot"></span>
        <span>${escapeHtml(card.pill)}</span>
      </div>
    </div>
    <div class="center">
      <h1>${escapeHtml(card.title)}</h1>
      <p>${escapeHtml(card.subtitle)}</p>
    </div>
    <div class="bottom">
      <div class="badges">
        ${card.badges.map(b => `<span class="badge">${escapeHtml(b)}</span>`).join('')}
      </div>
      <div class="domain">extratoestudos.com.br</div>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  await mkdir(ogDir, { recursive: true });
  const plexBase64 = (
    await readFile(resolve(projectRoot, 'fonts/ibm-plex-sans-latin-400-normal.woff2'))
  ).toString('base64');
  const plexSemiBase64 = (
    await readFile(resolve(projectRoot, 'fonts/ibm-plex-sans-latin-600-normal.woff2'))
  ).toString('base64');
  const frauncesBase64 = (
    await readFile(resolve(projectRoot, 'fonts/fraunces-latin-opsz-normal.woff2'))
  ).toString('base64');

  const fontsCss = `
    @font-face {
      font-family: 'IBM Plex Sans';
      font-weight: 400;
      src: url(data:font/woff2;base64,${plexBase64}) format('woff2');
    }
    @font-face {
      font-family: 'IBM Plex Sans';
      font-weight: 600;
      src: url(data:font/woff2;base64,${plexSemiBase64}) format('woff2');
    }
    @font-face {
      font-family: 'Fraunces';
      font-weight: 600;
      src: url(data:font/woff2;base64,${frauncesBase64}) format('woff2');
    }
  `;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });

    for (const card of OG_CARDS) {
      await page.setContent(buildOgHtml(card, fontsCss), { waitUntil: 'load' });
      const target = resolve(ogDir, card.file);
      await page.screenshot({ path: target, type: 'png' });
      const info = await stat(target);
      console.log(`OG gerado: assets/og/${card.file} (${info.size} bytes)`);
    }

    for (const pngName of LANDING_PNGS) {
      const pngPath = resolve(landingDir, pngName);
      const webpName = pngName.replace(/\.png$/i, '.webp');
      const webpPath = resolve(landingDir, webpName);
      const pngBase64 = (await readFile(pngPath)).toString('base64');
      const pngStat = await stat(pngPath);

      const webpBase64 = await page.evaluate(async b64 => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/webp', 0.88);
        return dataUrl.split(',')[1];
      }, pngBase64);

      const webpBuf = Buffer.from(webpBase64, 'base64');
      await writeFile(webpPath, webpBuf);
      if (webpBuf.length >= pngStat.size) {
        throw new Error(
          `WebP maior ou igual ao PNG em ${pngName}: ${webpBuf.length} >= ${pngStat.size}`
        );
      }
      console.log(
        `WebP gerado: assets/landing/${webpName} (${pngStat.size} -> ${webpBuf.length} bytes)`
      );
    }
  } finally {
    await browser.close();
  }
}

await main();
