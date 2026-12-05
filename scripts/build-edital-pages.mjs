// Páginas públicas de editais (4.1): /editais e /editais/<id>, geradas a partir do catálogo do app.
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/build-edital-pages.mjs <pasta de saída>
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  EDITAL_PAGE_IDS,
  buildEditalPageModel,
  renderEditalIndexHtml,
  renderEditalPageHtml,
} from '../src/domain/exams/edital-pages.ts';

const outDir = resolve(process.argv[2] || 'dist');
const models = EDITAL_PAGE_IDS.map(buildEditalPageModel);
await mkdir(resolve(outDir, 'editais'), { recursive: true });
await writeFile(resolve(outDir, 'editais.html'), renderEditalIndexHtml(models), 'utf8');
for (const model of models) {
  await writeFile(resolve(outDir, 'editais', `${model.id}.html`), renderEditalPageHtml(model), 'utf8');
}
console.log(`Páginas de editais: ${models.length + 1} em ${outDir}`);
