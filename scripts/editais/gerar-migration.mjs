// Gera a migration do catálogo da nuvem a partir dos presets do app (nuvem e app não divergem).
// Uso (na raiz do projeto):
//   node --import ./scripts/ts-resolve-hook.mjs scripts/editais/gerar-migration.mjs \
//     supabase/migrations/<data>_<nome>.sql "Descrição do lote" <tag>-<ano> [<tag>-<ano> ...] [--remover slug1,slug2]
// O preset de cada slug é o próprio slug sem o ano (ex.: pf-delegado-2025 → pf-delegado).
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { getExamPreset } = await import(
  pathToFileURL(process.cwd() + '/src/domain/exams/exam-presets.ts').href
);
const { BUILTIN_EXAM_CATALOG } = await import(
  pathToFileURL(process.cwd() + '/src/application/subjects/cloud-catalog-service.ts').href
);

const args = process.argv.slice(2);
const removeAt = args.indexOf('--remover');
const remove = removeAt >= 0 ? args.splice(removeAt, 2)[1].split(',').filter(Boolean) : [];
const [out, header, ...slugs] = args;
if (!out || !header || !slugs.length)
  throw new Error(
    'uso: gerar-migration.mjs <saida.sql> "<descrição>" <slug> [...] [--remover a,b]'
  );
const exams = slugs.map(slug => [slug, slug.replace(/-\d{4}$/, '')]);
const q = value => `'${String(value).replaceAll("'", "''")}'`;
const rows = exams.map(([slug, presetId]) => {
  if (!BUILTIN_EXAM_CATALOG.some(i => i.slug === slug))
    throw new Error(`slug fora do BUILTIN_EXAM_CATALOG: ${slug}`);
  const preset = getExamPreset(presetId);
  const item = BUILTIN_EXAM_CATALOG.find(i => i.slug === slug);
  const blueprint = {
    id: slug,
    name: preset.name,
    version: item.version,
    sources: [...preset.sources],
    description: preset.description,
    subjects: preset.subjects.map(s => ({
      id: s.id,
      name: s.name,
      topics: s.topics.map(t => ({ id: t.id, name: t.name })),
    })),
  };
  const topics = blueprint.subjects.reduce((n, s) => n + s.topics.length, 0);
  if (blueprint.subjects.length !== item.subjectsCount || topics !== item.topicsCount)
    throw new Error(`contagem divergente: ${slug}`);
  const json = JSON.stringify(blueprint);
  if (json.includes('$bp$')) throw new Error('delimitador no JSON');
  return `(
  ${q(slug)},
  ${q(item.title)},
  ${q(item.organizerBanca)},
  ${item.examYear},
  ${q(item.category)},
  false,
  ${q(item.version)},
  ${q(item.description)},
  ${item.subjectsCount},
  ${item.topicsCount},
  $bp$${json}$bp$::jsonb,
  ${q(item.publishedAt)}
)`;
});

const sql = `-- ${header}
-- Gerado a partir dos presets do app (src/domain/exams/exam-presets.ts), para os dois catálogos não divergirem.

INSERT INTO public.exam_catalog_templates (
  slug, title, organizer_banca, exam_year, category, is_premium, version, description,
  subjects_count, topics_count, blueprint_json, published_at
) VALUES
${rows.join(',\n')}
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  organizer_banca = EXCLUDED.organizer_banca,
  exam_year = EXCLUDED.exam_year,
  category = EXCLUDED.category,
  is_premium = EXCLUDED.is_premium,
  version = EXCLUDED.version,
  description = EXCLUDED.description,
  subjects_count = EXCLUDED.subjects_count,
  topics_count = EXCLUDED.topics_count,
  blueprint_json = EXCLUDED.blueprint_json,
  published_at = EXCLUDED.published_at,
  updated_at = now();
`;
const extra = remove.length
  ? `\n-- Modelos antigos que os editais acima substituem (sem chave estrangeira: quem já importou mantém as matérias).\nDELETE FROM public.exam_catalog_templates WHERE slug IN (${remove.map(q).join(', ')});\n`
  : '';
writeFileSync(out, sql + extra);
console.log('ok', sql.length);
