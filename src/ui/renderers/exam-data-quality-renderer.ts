const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char: string) =>
      (
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }) as Record<
          string,
          string
        >
      )[char]
  );
const labels: Record<string, any> = {
  insufficient: 'Evidência limitada',
  low: 'Base em revisão',
  moderate: 'Base utilizável',
  high: 'Base consistente',
};

export function renderExamDataQuality(model: Record<string, any>) {
  if (!model.examCount)
    return `<section class="exam-data-quality" aria-label="Qualidade do histórico"><strong>Evidência limitada</strong><p>Ainda não há provas anteriores para estimar incidência. Conte as questões por tópico de uma prova da banca ou importe uma em JSON.</p><a class="btn ghost small" href="#examImportHeading">Adicionar histórico</a></section>`;
  const coverage =
    model.coveragePercent == null
      ? 'Indisponível'
      : `${Number(model.coveragePercent).toLocaleString('pt-BR')}%`;
  const warningItems = model.warnings.map((warning: any) => `<li>${escape(warning)}</li>`).join('');
  return `<section class="exam-data-quality" aria-label="Qualidade do histórico"><header><h4>Qualidade do histórico</h4><strong>${escape(labels[model.confidence])}</strong></header><div class="exam-data-quality-metrics"><p><b>${model.examCount}</b><span>provas · ${model.completeExamCount} completas</span></p><p><b>${model.questionCount}</b><span>questões da banca classificadas</span></p><p><b>${coverage}</b><span>cobertura conhecida da base</span></p><p><b>${model.unresolvedQuestions}</b><span>sem classificação</span></p></div><p class="analytics-note">${model.lowConfidenceQuestions} classificações de baixa evidência · ${model.unreviewedQuestions} importadas sem revisão.</p>${warningItems ? `<aside class="context-note context-note--attention"><strong>Atenção</strong><ul class="exam-data-quality-warnings">${warningItems}</ul></aside>` : ''}<button class="btn ghost small" type="button" id="openExamClassificationReview">Revisar classificações</button></section>`;
}
