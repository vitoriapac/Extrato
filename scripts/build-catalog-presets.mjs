// Emite arquivos JSON individuais por edital em <outDir>/catalog/ para carregamento sob demanda.
// Uso: node --import ./scripts/ts-resolve-hook.mjs scripts/build-catalog-presets.mjs <pasta de saída>
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { EXAM_PRESETS } from '../src/domain/exams/exam-presets.ts';

const MAX_PRESET_FILE_BYTES = 2 * 1024 * 1024; // Bem abaixo do teto de 25 MiB da Cloudflare Workers
const outDir = resolve(process.argv[2] || 'dist');
const catalogDir = resolve(outDir, 'catalog');

await mkdir(catalogDir, { recursive: true });

const index = [];
let maxBytes = 0;

for (const preset of EXAM_PRESETS) {
  if (!/^[a-z0-9-]+$/.test(preset.id)) {
    throw new Error(`ID de preset inválido para catálogo estático: ${preset.id}`);
  }
  const subjects = preset.subjects || [];
  index.push({
    id: preset.id,
    name: preset.name,
    version: preset.version,
    examTags: preset.examTags || [],
    sources: preset.sources || [],
    description: preset.description || '',
    subjectCount: subjects.length,
    topicCount: subjects.reduce((sum, subject) => sum + (subject.topics || []).length, 0),
  });

  const payload = JSON.stringify(preset);
  const byteLength = Buffer.byteLength(payload, 'utf8');
  if (byteLength > MAX_PRESET_FILE_BYTES) {
    throw new Error(
      `Preset ${preset.id} excedeu ${MAX_PRESET_FILE_BYTES} bytes (${byteLength} bytes).`
    );
  }
  if (byteLength > maxBytes) maxBytes = byteLength;

  await writeFile(resolve(catalogDir, `${preset.id}.json`), payload, 'utf8');
}

await writeFile(resolve(catalogDir, 'index.json'), JSON.stringify(index), 'utf8');
console.log(
  `Catálogo particionado: ${EXAM_PRESETS.length} presets em ${catalogDir} (maior arquivo: ${(maxBytes / 1024).toFixed(1)} KB).`
);
