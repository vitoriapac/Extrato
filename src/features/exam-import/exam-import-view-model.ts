export const normalizeExamImportSearch = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
export function buildExamImportViewModel({
  state,
  preset,
  presets = [],
  topicLabel = () => '',
  preview = null,
  stepLimitNotice = null,
}: any = {}) {
  const presetQuery = normalizeExamImportSearch(state?.presetQuery?.trim()),
    query = normalizeExamImportSearch(state?.query?.trim()),
    visibleSubjects = (preset?.subjects || [])
      .map((subject: any) => {
        const allTopics = subject.topics || [],
          topics = allTopics
            .filter(
              (topic: any) =>
                !query ||
                normalizeExamImportSearch(
                  [
                    subject.name,
                    topic.name,
                    ...(subject.aliases || []),
                    ...(topic.aliases || []),
                    topicLabel(topic),
                    ...(topic.sourceRefs || []),
                  ].join(' ')
                ).includes(query)
            )
            .map((topic: any) => {
              const key = `${subject.id}:${topic.id}`;
              return {
                ...topic,
                key,
                checked: state.topicIds.has(key),
                scopeLabel: topicLabel(topic),
              };
            });
        const selectedCount = allTopics.filter((topic: any) =>
          state.topicIds.has(`${subject.id}:${topic.id}`)
        ).length;
        return {
          ...subject,
          topics,
          checked: allTopics.length > 0 && selectedCount === allTopics.length,
          indeterminate: selectedCount > 0 && selectedCount < allTopics.length,
          selectedCount,
          totalCount: allTopics.length,
        };
      })
      .filter((subject: any) => subject.topics.length);
  // busca do passo 1 (há ~230 editais): cada palavra no nome ou na descrição, sem acento
  const shownPresets = presetQuery
    ? presets.filter((item: { name: string; description?: string }) => {
        const text = normalizeExamImportSearch(`${item.name} ${item.description || ''}`);
        return presetQuery.split(/\s+/).every((word: string) => text.includes(word));
      })
    : presets;
  return {
    step: state.step,
    query: state.query || '',
    presetQuery: state.presetQuery || '',
    preset,
    presets: shownPresets,
    visibleSubjects,
    subjects: visibleSubjects,
    selectedTopics: state.topicIds.size,
    totalTopics: (preset?.subjects || []).reduce(
      (sum: any, subject: any) => sum + (subject.topics || []).length,
      0
    ),
    // no passo 1, não continuar com um edital escondido pela busca
    canContinue:
      state.step === 1
        ? !presetQuery || shownPresets.some((item: { id: string }) => item.id === preset?.id)
        : state.step !== 2 || state.topicIds.size > 0,
    preview,
    stepLimitNotice,
  };
}
