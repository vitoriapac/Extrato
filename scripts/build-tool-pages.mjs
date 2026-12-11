// Páginas públicas de ferramentas gratuitas: /ferramentas e /ferramentas/<slug>.
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/build-tool-pages.mjs <pasta de saída>
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  TOOL_PAGES,
  buildExamWeightPresets,
  renderToolIndexHtml,
  renderToolPageHtml,
} from '../src/domain/seo/tool-pages.ts';
import { FreeToolApp } from '../src/ui/tools/FreeToolApp.tsx';

const outDir = resolve(process.argv[2] || 'dist');
const examPresets = buildExamWeightPresets();
// O bundle tem cache imutável de 1 ano: o link leva a versão do build gravada em index.html.
const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const version = indexHtml.match(/src\/app\.bundle\.js\?v=([^"'\s]+)/)?.[1];
if (!version) throw new Error('Versão do build não encontrada em index.html.');

await mkdir(resolve(outDir, 'ferramentas'), { recursive: true });
await writeFile(resolve(outDir, 'ferramentas.html'), renderToolIndexHtml(TOOL_PAGES), 'utf8');

for (const tool of TOOL_PAGES) {
  const presetsForTool = tool.usesExamPresets ? examPresets : [];
  const ssrToolHtml = renderToString(
    h(FreeToolApp, { slug: tool.slug, examPresets: presetsForTool })
  );
  const html = renderToolPageHtml(
    tool,
    ssrToolHtml,
    tool.usesExamPresets ? { examPresets: presetsForTool } : undefined
  );
  await writeFile(
    resolve(outDir, 'ferramentas', `${tool.slug}.html`),
    html.replace('/src/tools.bundle.js"', `/src/tools.bundle.js?v=${version}"`),
    'utf8'
  );
}

console.log(`Páginas de ferramentas: ${TOOL_PAGES.length + 1} em ${outDir}`);
