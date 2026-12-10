import { NEXT_BEST_ACTION_STATES } from '../../application/diagnostics/build-next-best-action.js';
import { formatStudyMinutes as formatPlanMinutes } from '../format-study-time.js';

const minutes = (value: number | null | undefined) =>
  value == null ? 'Não estimado' : formatPlanMinutes(value);
export function renderNextBestAction(
  model: Record<string, any>,
  { escapeHtml, escapeAttr, dailyPriority = null }: any
) {
  const actionable = [
    NEXT_BEST_ACTION_STATES.ACTION_REQUIRED,
    NEXT_BEST_ACTION_STATES.ACTION_OPTIONAL,
  ].includes(model.state);
  if (!actionable)
    return `<section class="next-best-action" aria-label="Sugestão do diagnóstico" data-action-state="${escapeAttr(model.state)}"><span class="diagnostic-kicker">SUGESTÃO DO DIAGNÓSTICO</span><h4>${escapeHtml(({ MAINTAIN_PLAN: 'Manter o plano', INSUFFICIENT_EVIDENCE: 'Reunir evidências', NO_ELIGIBLE_ACTION: 'Nenhuma ação elegível agora' } as Record<string, any>)[model.state] || 'Sugestão do diagnóstico indisponível')}</h4><p>${escapeHtml(model.reason)}</p></section>`;
  const action = model.action;
  const outside = Boolean(dailyPriority?.unplannedAction && dailyPriority.action?.id === action.id);
  const optional = outside || model.state === NEXT_BEST_ACTION_STATES.ACTION_OPTIONAL;
  // Seguir o plano ou dispensar a sugestão se decide no cartão "Sugestão de estudo" de Hoje; aqui só a explicação.
  const planChoice =
    outside && !dailyPriority?.nextItem
      ? '<p class="context-note">Não há atividade pendente elegível no plano atual.</p>'
      : '';
  const head = `<span class="diagnostic-kicker">${outside ? 'SUGESTÃO DO DIAGNÓSTICO · FORA DO PLANO' : 'SUGESTÃO DO DIAGNÓSTICO'}</span><h4>${escapeHtml(model.label)} · ${escapeHtml(model.topicName)}</h4>`;
  const detail = `<p>${escapeHtml(model.subjectName)} · ${minutes(action.suggestedMinutes)}</p><p><strong>Por quê?</strong> ${escapeHtml([model.diagnosis, ...model.reasons].filter(Boolean).join(' · ') || 'Prioridade calculada pelos dados disponíveis.')}</p>${model.projectionReason ? `<details class="limits-disclosure"><summary>Também na projeção até a prova</summary><p class="context-note context-note--info">${escapeHtml(model.projectionReason)}</p></details>` : ''}<p class="diagnostic-quality">Evidência: ${escapeHtml(model.evidence)}</p><p class="next-best-action__plan">${model.activePlanId ? `Plano confirmado: ${minutes(model.currentAllocationMinutes)} neste tópico · ${minutes(model.weeklyPlannedMinutes)} planejados por semana.` : 'Nenhum plano semanal confirmado para comparar esta ação.'} Capacidade semanal: ${minutes(model.weeklyCapacityMinutes)}.</p>${planChoice}<div class="diagnostic-row-buttons"><button class="btn ${optional ? 'ghost ' : ''}small" type="button" data-study-action-source="${escapeAttr(action.source)}" data-study-action-id="${escapeAttr(action.id)}" data-activity-type="${escapeAttr(action.activityType)}" data-delegated-click="executeStudyRecommendation('${escapeAttr(action.id)}','${escapeAttr(action.source)}')">${escapeHtml(outside ? 'Estudar como atividade adicional' : model.label)}</button><button class="btn ghost small" type="button" data-next-best-preview="${escapeAttr(action.id)}">Pré-visualizar no plano</button><button class="btn ghost small" type="button" data-performance-jump="subjects" data-performance-subject-id="${escapeAttr(action.subjectId)}" data-performance-topic-id="${escapeAttr(action.topicId)}">Ver evolução</button></div>`;
  const next = outside ? dailyPriority?.nextItem : null;
  // Uma próxima ação em todas as telas: com plano, ela é o item do Plano de hoje; o diagnóstico divergente fica recolhido.
  if (next)
    return `<section class="next-best-action" aria-label="Próxima ação" data-decision-role="planned" data-action-state="${escapeAttr(model.state)}"><h4>Próxima ação: ${escapeHtml(next.topicName || 'Tópico')}</h4><p>${escapeHtml(next.subjectName || 'Disciplina')} · ${minutes(next.plannedMinutes)} · no Plano de hoje</p><div class="diagnostic-row-buttons"><button class="btn small" type="button" data-delegated-click="navigateKpi('hoje')">Abrir o plano de hoje</button></div><details class="limits-disclosure next-best-action__outside"><summary>O diagnóstico também sugere: ${escapeHtml(model.label)} · ${escapeHtml(model.topicName)}</summary>${detail}</details></section>`;
  return `<section class="next-best-action" aria-label="Sugestão do diagnóstico" data-decision-role="recommendation" data-action-state="${escapeAttr(model.state)}">${head}${detail}</section>`;
}

export function renderPlanRecommendationChoice(
  action: Record<string, any>,
  priority: Record<string, any>,
  { escapeHtml, escapeAttr, withExtras = true }: any
) {
  if (!priority?.unplannedAction || priority.action?.id !== action.id) return '';
  const item = priority.nextItem;
  const planTopic = item
    ? `${item.subjectName || 'Disciplina'} · ${item.topicName || 'Tópico'}`
    : '';
  // Sem botão de seguir o plano: o "Iniciar" do Plano de hoje é a única ação principal da aba.
  return (
    '<section class="plan-recommendation-choice" aria-label="Plano e sugestão"><p class="context-note">Sugestão do diagnóstico fora do Plano de hoje.' +
    (item
      ? ' A próxima ação continua sendo ' + escapeHtml(planTopic) + ', no Plano de hoje.'
      : ' Não há atividade pendente elegível no plano atual.') +
    '</p>' +
    (withExtras ? renderPlanRecommendationExtras(action, { escapeAttr }) : '') +
    '</section>'
  );
}
// Secondary plan-choice actions, kept separate so the study card can tuck them under "Outras opções".
export function renderPlanRecommendationExtras(action: Record<string, any>, { escapeAttr }: any) {
  return (
    '<button class="btn ghost small" type="button" data-next-best-preview="' +
    escapeAttr(action.id) +
    '">Pré-visualizar no plano</button><button class="btn ghost small" type="button" data-ignore-outside-suggestion>Dispensar esta sugestão agora</button>'
  );
}
