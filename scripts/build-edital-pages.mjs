// Páginas públicas de editais (4.1): /editais, hubs por carreira /editais/<carreira> e /editais/<id>.
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/build-edital-pages.mjs <pasta de saída>
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  EDITAL_CAREER_HUBS,
  EDITAL_PAGE_IDS,
  buildEditalPageModel,
  careerSlugForEditalId,
  renderEditalCareerHubHtml,
  renderEditalIndexHtml,
  renderEditalPageHtml,
} from '../src/domain/exams/edital-pages.ts';

const outDir = resolve(process.argv[2] || 'dist');
const models = EDITAL_PAGE_IDS.map(buildEditalPageModel);
await mkdir(resolve(outDir, 'editais'), { recursive: true });
await writeFile(resolve(outDir, 'editais.html'), renderEditalIndexHtml(models), 'utf8');

for (const hub of EDITAL_CAREER_HUBS) {
  const careerModels = models.filter(model => careerSlugForEditalId(model.id) === hub.slug);
  await writeFile(
    resolve(outDir, 'editais', `${hub.slug}.html`),
    renderEditalCareerHubHtml(hub, careerModels),
    'utf8'
  );
}

for (const model of models) {
  await writeFile(
    resolve(outDir, 'editais', `${model.id}.html`),
    renderEditalPageHtml(model, models),
    'utf8'
  );
}
console.log(
  `Páginas de editais: ${models.length + EDITAL_CAREER_HUBS.length + 1} (${EDITAL_CAREER_HUBS.length} hubs) em ${outDir}`
);
