// Páginas públicas de ferramentas gratuitas: /ferramentas e /ferramentas/<slug>.
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/build-tool-pages.mjs <pasta de saída>
import { mkdir, writeFile } from 'node:fs/promises';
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

await mkdir(resolve(outDir, 'ferramentas'), { recursive: true });
await writeFile(resolve(outDir, 'ferramentas.html'), renderToolIndexHtml(TOOL_PAGES), 'utf8');

for (const tool of TOOL_PAGES) {
  const presetsForTool = tool.usesExamPresets ? examPresets : [];
  const ssrToolHtml = renderToString(h(FreeToolApp, { slug: tool.slug, examPresets: presetsForTool }));
  const html = renderToolPageHtml(
    tool,
    ssrToolHtml,
    tool.usesExamPresets ? { examPresets: presetsForTool } : undefined
  );
  await writeFile(resolve(outDir, 'ferramentas', `${tool.slug}.html`), html, 'utf8');
}

console.log(`Páginas de ferramentas: ${TOOL_PAGES.length + 1} em ${outDir}`);
