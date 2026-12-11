// Confere se cada edital do catálogo da nuvem bate com o preset do app (matérias e tópicos).
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/editais/conferir-contagens.mjs
import { pathToFileURL } from 'node:url';
const { getExamPreset } = await import(
  pathToFileURL(process.cwd() + '/src/domain/exams/exam-presets.ts').href
);
const { BUILTIN_EXAM_CATALOG } = await import(
  pathToFileURL(process.cwd() + '/src/application/subjects/cloud-catalog-service.ts').href
);

// Modelos curados à mão antes dos presets (resumo menor que o preset, de propósito).
const CURADOS = new Set(['caixa-tbn-2024', 'bb-escriturario-2023']);
let erros = 0;
for (const item of BUILTIN_EXAM_CATALOG) {
  const preset = getExamPreset(item.slug.replace(/-\d{4}$/, ''));
  if (!preset || preset.id === 'empty' || CURADOS.has(item.slug)) continue;
  const topics = preset.subjects.reduce((n, s) => n + s.topics.length, 0);
  if (preset.subjects.length === item.subjectsCount && topics === item.topicsCount) continue;
  erros++;
  console.log(
    `${item.slug}: preset ${preset.subjects.length}/${topics}, nuvem ${item.subjectsCount}/${item.topicsCount}` +
      (topics ? '' : ' (preset vazio: a tag está em EXAM_TAGS?)')
  );
}
console.log(erros ? `${erros} divergência(s)` : 'ok: nuvem e presets batem');
process.exitCode = erros ? 1 : 0;
