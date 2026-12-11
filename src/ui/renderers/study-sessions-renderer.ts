import { renderIconSvg } from '../primitives/icon.js';

export function buildSessionHistoryPresentation({ total, filtered, dateLabel = '' }: any = {}) {
  const count = `${total} ${total === 1 ? 'sessão' : 'sessões'}`;
  const filteredLabel = filtered === total ? '' : `${filtered} de ${count} no filtro atual`;
  return {
    count,
    summary: [dateLabel ? `Dia selecionado: ${dateLabel}` : '', filteredLabel]
      .filter(Boolean)
      .join(' · '),
    emptyTitle:
      total === 0 ? 'Seu histórico de estudos começa aqui' : 'Nenhuma sessão neste filtro',
    emptyMessage:
      total === 0
        ? 'Inicie o cronômetro ou registre uma sessão para acompanhar sua execução.'
        : 'Ajuste o período, a disciplina ou o tipo de sessão para encontrar outros registros.',
  };
}

const SESSION_TYPE_ICONS: Record<string, string> = {
  study: 'book',
  review: 'repeat',
  questions: 'pencil',
  simulation: 'clipboard-text',
};
const sessionTypeIcon = (type: string) =>
  SESSION_TYPE_ICONS[type]
    ? renderIconSvg(SESSION_TYPE_ICONS[type], { size: 14, className: 'icon-inline' })
    : '';

export function renderStudySessionRead({
  session,
  view,
  detailsId,
  expanded,
  mobile,
  escapeHtml,
  escapeAttr,
  pluralize,
}: any) {
  if (mobile)
    return `<tr class="mobile-history-row" data-id="${session.id}"><td colspan="5"><article class="mobile-history-card"><div class="mobile-card-head"><div><div class="mobile-card-date">${escapeHtml(view.date)} · ${escapeHtml(view.time)}</div><div class="mobile-card-title">${escapeHtml(view.subject)}</div><div class="mobile-card-subtitle">${escapeHtml(view.topic)}</div></div><button class="btn ghost small" data-delegated-click="editStudySession('${session.id}')">Editar</button></div><div class="mobile-card-metrics"><span>${sessionTypeIcon(session.type)}${escapeHtml(view.type)}</span><span>${escapeHtml(view.duration)}</span>${view.questions ? `<span>${pluralize(view.questions, 'questão', 'questões')}</span><strong>${view.accuracy}%</strong>` : ''}${view.notes ? `<span title="${escapeAttr(view.notes)}">${renderIconSvg('file-text', { size: 12, className: 'inline-block align-middle mr-1' })}${escapeHtml(view.notes)}</span>` : ''}</div></article></td></tr>`;
  return `<tr class="history-read-row history-desktop-row" data-id="${session.id}"><td><div class="row-primary">${escapeHtml(view.date)}</div><div class="row-secondary">${escapeHtml(view.time)}</div></td><td class="number-cell">${escapeHtml(view.duration)}</td><td><div class="row-primary">${escapeHtml(view.subject)}</div><div class="row-secondary">${escapeHtml(view.topic)}</div></td><td><div class="row-primary">${view.questions ? pluralize(view.questions, 'questão', 'questões') : 'Sem questões'}</div><div class="row-secondary">${view.accuracy === null ? '—' : view.accuracy + '% de acerto'}</div></td><td class="session-actions"><button class="btn ghost small" aria-expanded="${expanded}" ${expanded ? `aria-controls="${detailsId}"` : ''} data-delegated-click="toggleSessionDetails('${session.id}')">Detalhes</button><button class="btn ghost small" data-delegated-click="editStudySession('${session.id}')">Editar</button></td></tr>${expanded ? `<tr class="session-details-row" id="${detailsId}"><td colspan="5"><dl><div><dt>Tipo</dt><dd>${sessionTypeIcon(session.type)}${escapeHtml(view.type)}</dd></div><div><dt>Observação</dt><dd>${escapeHtml(view.notes || 'Sem observação')}</dd></div><div><dt>Atividade do plano</dt><dd>${session.planItemId ? 'Vinculada ao plano diário' : 'Sem vínculo'}</dd></div></dl></td></tr>` : ''}`;
}

export function renderStudySessionEdit({
  session,
  draft,
  typeOptions,
  subjectOptions,
  topicOptions,
  escapeHtml,
}: any) {
  return `<tr class="row-editing" data-id="${session.id}"><td colspan="10"><div class="inline-edit-form"><label>Data<input type="date" value="${draft.date || ''}" data-delegated-change="updateStudySessionDraft('date',this.value)"></label><label>Duração (min)<input type="number" min="0" value="${Math.floor((Number(draft.durationSeconds) || 0) / 60)}" data-delegated-input="updateStudySessionDraft('durationMinutes',this.value)"></label><label>Tipo<select data-delegated-change="updateStudySessionDraft('type',this.value)">${typeOptions}</select></label><label>Disciplina<select data-delegated-change="updateStudySessionDraft('subjectId',this.value||null)"><option value="">Sem disciplina</option>${subjectOptions}</select></label><label>Tópico<select data-delegated-change="updateStudySessionDraft('topicId',this.value||null)"><option value="">Sem tópico</option>${topicOptions}</select></label><label>Questões<input type="number" min="0" value="${Number(draft.questionsResolved) || 0}" data-delegated-input="updateStudySessionDraft('questionsResolved',this.value)"></label><label>Acertos<input type="number" min="0" value="${Number(draft.correctAnswers) || 0}" data-delegated-input="updateStudySessionDraft('correctAnswers',this.value)"></label><label class="edit-notes-field">Observação<textarea data-delegated-input="updateStudySessionDraft('notes',this.value)">${escapeHtml(draft.notes || '')}</textarea></label><div class="inline-edit-actions"><button class="btn ghost small" data-delegated-click="cancelStudySessionEdit()">Cancelar</button><button class="btn small" data-delegated-click="saveStudySessionEdit()">Salvar alterações</button><button class="btn ghost small" data-delegated-click="deleteStudySession('${session.id}')">Excluir</button></div></div></td></tr>`;
}

export function renderStudySessionDayHeader({
  date,
  sessions,
  expanded,
  formatDate,
  formatDuration,
  pluralize,
  escapeAttr,
}: any) {
  const seconds = sessions.reduce(
    (sum: any, session: any) => sum + (Number(session.durationSeconds) || 0),
    0
  );
  const questions = sessions.reduce(
    (sum: any, session: any) => sum + (Number(session.questionsResolved) || 0),
    0
  );
  const correct = sessions.reduce(
    (sum: any, session: any) => sum + (Number(session.correctAnswers) || 0),
    0
  );
  const accuracy = questions > 0 ? ` · ${Math.round((correct / questions) * 100)}% de acerto` : '';
  const label = date === 'Sem data' ? date : formatDate(date);
  return `<tr class="session-day-row"><td colspan="5"><button type="button" class="session-day-toggle" aria-expanded="${expanded}" data-delegated-click="toggleSessionDay('${escapeAttr(date)}')"><span>${label} · ${pluralize(sessions.length, 'sessão', 'sessões')} · ${formatDuration(seconds)} · ${pluralize(questions, 'questão', 'questões')}${accuracy}</span><span class="session-day-chevron" aria-hidden="true">›</span></button></td></tr>`;
}
