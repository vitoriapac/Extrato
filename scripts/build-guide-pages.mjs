// Páginas públicas de guias práticos e comparativos: /guias e /guias/<slug>.
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/build-guide-pages.mjs <pasta de saída>
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  GUIDE_PAGES,
  renderGuideIndexHtml,
  renderGuidePageHtml,
} from '../src/domain/seo/guide-pages.ts';

const outDir = resolve(process.argv[2] || 'dist');
await mkdir(resolve(outDir, 'guias'), { recursive: true });
await writeFile(resolve(outDir, 'guias.html'), renderGuideIndexHtml(GUIDE_PAGES), 'utf8');
for (const guide of GUIDE_PAGES) {
  await writeFile(
    resolve(outDir, 'guias', `${guide.slug}.html`),
    renderGuidePageHtml(guide),
    'utf8'
  );
}
console.log(`Páginas de guias: ${GUIDE_PAGES.length + 1} em ${outDir}`);
