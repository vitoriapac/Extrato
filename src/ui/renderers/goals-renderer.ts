import { formatDecimal } from '../../core/format-number.js';
import { renderAdherenceTargetSetting } from './adherence-target-renderer.js';

const ADVANCED_GOALS: Record<string, string> = {
  weeklyTopics: 'Meta de tópicos e simulados na semana',
  simulations: 'Meta de tópicos e simulados na semana',
};

export function renderGoals(
  model: Record<string, any>,
  { adherenceTarget, escapeHtml, initialSuggestions = [], weeklyCapacityMinutes = null }: any = {}
) {
  const card = (item: Record<string, any>) => {
    const suggested = initialSuggestions.includes(item.key);
    const unit = (value: number) =>
      item.id === 'accuracy'
        ? '%'
        : item.id === 'studyDays'
          ? value === 1
            ? ' dia'
            : ' dias'
          : '';
    const remaining = Math.round((item.remaining ?? 0) * 10) / 10;
    // Essencial: ficam as metas de acerto, dias e questões; as demais esperam atrás de "Mostrar …".
    const advanced = ADVANCED_GOALS[item.id];
    return `<article class="meta-card"${advanced ? ` data-advanced="${advanced}" data-advanced-key="metas-avancadas"` : ''}><div class="meta-info"><div class="meta-name">${escapeHtml(item.label)}</div><div class="meta-formula">${escapeHtml(item.description)}</div>${suggested ? '<small class="context-note">Sugestão inicial editável</small>' : ''}</div><div class="meta-progress-block"><div class="meta-progress-track"><div class="meta-progress-fill ${item.state === 'achieved' ? 'over' : ''}" style="width:${item.progressClamped}%"></div></div><div class="meta-progress-label"><span>${item.measured ? formatDecimal(item.current) + unit(item.current) : 'Sem dados'} / ${item.target ?? '—'}${item.target == null ? '' : unit(item.target)}</span><span>${item.progress == null ? 'Aguardando registros' : item.progress + '% da meta'}</span></div></div><label class="meta-inputs">Meta: <input type="number" min="${item.id === 'studyDays' ? 1 : 0}" ${item.id === 'accuracy' ? 'max="100"' : item.id === 'studyDays' ? 'max="7"' : ''} step="1" value="${item.target ?? 0}" aria-label="${escapeHtml(item.label)}" data-delegated-blur="updateMeta('${item.key}', this.value)">${unit(Number(item.target))}</label><small class="result-goal-status">${suggested ? 'Escolha um objetivo compatível com sua rotina' : item.state === 'achieved' ? 'Meta atingida' : item.remaining == null ? 'Aguardando registros' : `${remaining === 1 ? 'Falta' : 'Faltam'} ${formatDecimal(remaining)}${item.id === 'accuracy' ? ' p.p.' : unit(remaining)} para atingir a meta`}</small></article>`;
  };
  const group = (key: string, title: string, description: string, ids: any[], extra = '') =>
    `<section class="goal-group goal-group--${key}" aria-labelledby="goalGroup-${key}"><header class="module-heading module-heading--compact"><h4 class="module-heading__title" id="goalGroup-${key}">${title}</h4><p class="module-heading__description">${description}</p></header>${ids
      .map((id: any) => model.items.find((item: any) => item.id === id))
      .filter(Boolean)
      .map(card)
      .join('')}${extra}</section>`;
  const guidance = initialSuggestions.length
    ? `<p class="context-note" role="note">Os valores identificados como sugestões são padrões de partida, não metas calculadas para sua capacidade. Revise-os antes de interpretar pendências.${weeklyCapacityMinutes == null ? '' : ` Sua disponibilidade declarada é de ${formatDecimal(weeklyCapacityMinutes / 60)} h por semana.`} Editar metas de tópicos ou questões não modifica essa disponibilidade.</p>`
    : '';
  return (
    guidance +
    group(
      'outcome',
      'Resultado',
      'Metas de acerto em questões e simulados. Não representam probabilidade de aprovação.',
      ['accuracy'],
      '<a class="btn ghost small" href="#subjectAccuracyGoals">Personalizar metas por disciplina</a>'
    ) +
    group(
      'routine',
      'Rotina',
      'Consistência e crédito compatível ao planejamento.',
      ['studyDays'],
      `<div data-advanced="meta de aderência">${renderAdherenceTargetSetting(adherenceTarget)}</div>`
    ) +
    group(
      'volume',
      'Volume',
      'Tópicos, questões e simulados da semana. Disponibilidade em horas é configurada separadamente.',
      ['weeklyTopics', 'questions', 'simulations'],
      '<a class="btn ghost small" href="#metasCapacity">Configurar disponibilidade em horas</a>'
    )
  );
}
