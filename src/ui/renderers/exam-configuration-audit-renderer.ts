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
  divergent: 'Divergente',
  review: 'Revisar',
  aligned: 'Alinhado',
  insufficient: 'Evidência limitada',
  unconfigured: 'Sem configuração',
};

export function renderExamConfigurationAudit(model: Record<string, any>) {
  const candidates = model.rows.filter(
    (row: any) => row.status === 'divergent' || row.status === 'review'
  );
  const items = candidates
    .map(
      (row: any) =>
        `<li><button class="btn ghost small" type="button" data-audit-topic="${escape(row.topicId)}">${escape(row.subjectName)} — ${escape(row.name)}</button><span>${escape(labels[row.status])} · diferença ${row.divergence} pontos · ${escape(row.confidenceLabel.toLowerCase())}</span><small>Configurado ${Math.round(row.configuredImpact)} · Histórico ${Math.round(row.historicalEstimate)} · Usado ${Math.round(row.validatedImpact)} (${escape(row.configuredSourceLabel)})</small></li>`
    )
    .join('');
  const divergentText =
    model.reviewCount === 0 && model.divergentCount > 0
      ? `${model.divergentCount} ainda sem base histórica suficiente para revisar`
      : `${model.divergentCount} diferem da incidência histórica (≥ 15 pts na escala de impacto)`;
  return `<section class="exam-configuration-audit" aria-label="Configurado e histórico observado"><h4>Configurado × histórico</h4><p class="analytics-note">${model.reviewCount} para revisar · ${model.alignedCount} coincidem com o histórico · ${divergentText}. Diferir não indica erro: só pede revisão quando o histórico é suficiente. A comparação usa uma estimativa histórica na escala de impacto, não o peso oficial por questão. Ela não altera configurações.</p>${items ? `<ul>${items}</ul>` : '<p class="analytics-note">Nenhuma divergência sustentada por histórico suficiente. Abra um tópico na matriz para ver os valores disponíveis.</p>'}</section>`;
}
