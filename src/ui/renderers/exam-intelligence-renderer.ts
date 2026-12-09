import { pluralize } from '../../core/utils.js';
import { renderEvidenceQuality } from './evidence-quality-renderer.js';
import { escapeHtml } from '../../core/utils.js';

export function renderExamIntelligence(
  model: Record<string, any>,
  { projection = null }: any = {}
) {
  if (model.state === 'empty')
    return '<p class="analytics-note">Nenhuma prova histórica completa no concurso ativo. Provas parciais não contam como ausência de tópicos.</p>';
  const riskIds = new Set(
    projection?.status !== 'insufficient_data'
      ? (projection?.topicRisks || []).map((item: any) => item.topicId)
      : []
  );
  const rows = model.rows
    .map(
      (row: any) =>
        `<li class="exam-intelligence-item"><strong>${escapeHtml(row.subjectName)} — ${escapeHtml(row.name)}</strong><span>Impacto ${row.impact == null ? 'sem dados' : `${Math.round(row.impact)}/100`} · presença ${row.presencePercent}% · ${row.presentExamCount} de ${row.analyzedExamCount} provas</span><span>${pluralize(row.questionCount, 'questão', 'questões')} · participação ${row.participationPercent ?? '—'}% · Base histórica ${escapeHtml(row.confidenceLabel.toLowerCase())}</span>${riskIds.has(row.topicId) ? '<span class="context-note context-note--info">Lacuna pessoal de alto impacto também considerada na trajetória até a prova.</span>' : ''}${renderEvidenceQuality({ label: row.confidenceLabel, counts: { 'Provas analisadas': row.analyzedExamCount, 'Questões históricas': row.questionCount }, reasons: ['A base histórica se refere às provas da banca, separada do desempenho pessoal.'] })}</li>`
    )
    .join('');
  return `<p class="analytics-note">${model.completeExamCount} provas completas analisadas${model.scopedExamCount > model.completeExamCount ? ` · ${pluralize(model.scopedExamCount - model.completeExamCount, 'parcial ou sem cobertura', 'parciais ou sem cobertura')}` : ''}. Evidência média ou alta pode ajustar o impacto na prioridade; pesos oficiais e manuais são preservados.</p>${riskIds.size ? '<details class="limits-disclosure"><summary>Como ler esta aba</summary><p class="analytics-note">Os marcadores de trajetória cruzam impacto da prova com domínio pessoal medido. Não alteram pesos oficiais ou a ordem das prioridades.</p></details>' : ''}${rows ? `<template data-lazy><ol class="exam-intelligence-list">${rows}</ol></template>` : '<p class="analytics-note">Nenhuma questão histórica foi vinculada aos tópicos deste concurso.</p>'}`;
}
