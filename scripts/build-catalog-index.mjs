import { EXAM_PRESETS } from '../src/domain/exams/exam-presets.ts';

const index = EXAM_PRESETS.map(preset => {
  const subjects = preset.subjects || [];
  return {
    id: preset.id,
    name: preset.name,
    version: preset.version,
    examTags: preset.examTags || [],
    sources: preset.sources || [],
    description: preset.description || '',
    subjectCount: subjects.length,
    topicCount: subjects.reduce((sum, subject) => sum + (subject.topics || []).length, 0),
    subjects: [],
    _partial: subjects.length > 0,
  };
});

process.stdout.write(
  `/* Arquivo gerado. Edite os modulos em src/, nao este bundle. */\n` +
    `globalThis.StudyTrackExamCatalog={EXAM_PRESETS:${JSON.stringify(index)}};\n`
);
