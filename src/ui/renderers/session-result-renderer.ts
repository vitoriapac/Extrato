import { renderIconSvg } from '../primitives/icon.js';

function renderLedger(ledger: Record<string, any>) {
  if (!ledger) return '';
  const line = (label: string, value: Record<string, any> | null | undefined) =>
    value
      ? `<div><dt>${label}</dt><dd>${value.before} → <strong class="session-ledger__after">${value.after}</strong></dd></div>`
      : '';
  const lines = line('Estudado hoje', ledger.studied) + line('Plano de hoje', ledger.plan);
  return `<div class="session-ledger" role="group" aria-label="Lançamento no extrato de hoje"><p class="session-ledger__credit"><span>Somado hoje</span><strong>${ledger.credit}</strong></p>${ledger.detail ? `<p class="session-ledger__done">${ledger.detail}</p>` : ''}${lines ? `<dl>${lines}</dl>` : ''}${ledger.completed ? `<p class="session-ledger__done">Atividade do plano concluída · ${ledger.completed.done} de ${ledger.completed.total}</p>` : ''}</div>`;
}
function renderDayClosed(
  closed: { activities: number; studied: string; planned: string | null } | null | undefined
) {
  if (!closed) return '';
  const activities = `${closed.activities} de ${closed.activities} ${closed.activities === 1 ? 'atividade' : 'atividades'}`;
  const time = closed.planned
    ? `${closed.studied} estudados de ${closed.planned} planejados`
    : `${closed.studied} estudados`;
  return `<section class="day-closed" aria-label="Fechamento do dia"><p class="day-closed__title">${renderIconSvg('circle-check', { size: 16, className: 'icon-inline' })}Plano de hoje fechado</p><p class="day-closed__line"><span>${activities}</span><strong>${time}</strong></p><p class="day-closed__note">O que vier agora entra no extrato como estudo avulso.</p></section>`;
}
function renderEffects(effects: Record<string, any> | null) {
  if (!effects) return '';
  const { readiness, reviews, goal } = effects;
  const delta =
    readiness?.delta == null
      ? ''
      : readiness.delta === 0
        ? ' <span class="session-effects__delta">sem variação</span>'
        : ` <span class="session-effects__delta">(${readiness.delta > 0 ? '+' : '−'}${Math.abs(readiness.delta)})</span>`;
  const rows =
    (readiness
      ? `<div><dt>Prontidão de hoje (prévia)</dt><dd>${readiness.text}${delta}</dd></div>`
      : '') +
    (goal ? `<div><dt>Plano do dia</dt><dd>${goal}</dd></div>` : '') +
    (reviews ? `<div><dt>Revisões agendadas</dt><dd>${reviews.text}</dd></div>` : '');
  const factors = readiness?.factors?.length
    ? `<p>Fatores que mudaram${readiness.confidence ? ` · evidência ${String(readiness.confidence).toLocaleLowerCase('pt-BR')}` : ''}:</p><ul>${readiness.factors.map((factor: any) => `<li>${factor.label}: ${factor.before} → ${factor.after}/100 · contribuição ${factor.contribution > 0 ? '+' : ''}${factor.contribution.toFixed(1).replace('.', ',')} ponto(s)</li>`).join('')}</ul>`
    : '';
  const explanation = readiness?.reason
    ? `<p>${readiness.reason}</p>`
    : readiness && readiness.delta != null
      ? '<p>O índice reúne diferentes sinais, que podem mudar em conjunto. Consulte Desempenho para ver os fatores; não representa probabilidade de aprovação.</p>'
      : '';
  return `<dl class="session-effects" aria-label="Efeitos desta sessão">${rows}</dl>${factors}${explanation}`;
}
function renderAchievement(
  note: Record<string, any> | null | undefined,
  escapeHtml: (value: any) => string
) {
  // A conquista recém-ganha já aparece no aviso flutuante; aqui fica só a mais perto.
  if (!note?.text || note.kind === 'unlocked') return '';
  return `<p class="session-achievement" data-achievement-note="${note.kind === 'unlocked' ? 'unlocked' : 'near'}">${renderIconSvg('award', { size: 14, className: 'icon-inline' })}<span>${escapeHtml(note.text)}</span></p>`;
}
export function renderSessionResult(
  model: Record<string, any>,
  { escapeHtml = String, escapeAttr = escapeHtml }: any = {}
) {
  const questionSummary = model.questions
    ? ` · ${model.questions.resolved} questões · ${model.questions.correct} acertos (${model.questions.accuracy}%)`
    : '';
  // Um só botão principal: com plano, seguir para a próxima atividade; o resto é opcional.
  const button = model.plan
    ? `<button class="btn small" type="button" data-delegated-click="openNextSessionAction()">${model.plan.continues ? 'Continuar esta atividade →' : 'Ir para a próxima atividade →'}</button>`
    : '<button class="btn ghost small" type="button" data-delegated-click="openNextSessionAction()">Voltar ao plano de hoje</button>';
  const chainQuestionsBtn =
    model.subjectId && model.rawType !== 'questions'
      ? `<button class="btn ghost small chain-questions-btn" type="button" data-delegated-click="chainQuestionsForTopic('${escapeAttr(model.subjectId)}', '${escapeAttr(model.topicId || '')}')">${renderIconSvg('list-check', { size: 14, className: 'icon-inline' })}Registrar questões deste tópico →</button>`
      : '';
  // Na 1ª sessão, o diário é mais um pedido na tela; aparece a partir da 2ª.
  const journalBtn =
    model.sessionId && !model.isFirstSession
      ? `<button class="btn ghost small session-journal-btn" type="button" data-delegated-click="openSessionJournalEntry('${escapeAttr(model.sessionId)}')">${renderIconSvg('book', { size: 14, className: 'icon-inline' })}Registrar o que aprendeu?</button>`
      : '';
  const actionCluster =
    chainQuestionsBtn || journalBtn
      ? `<div class="session-result-actions">${model.plan ? button : ''}${chainQuestionsBtn}${journalBtn}${model.plan ? '' : button}</div>`
      : button;
  const accountInvite = model.inviteAccount
    ? `<aside class="mt-3 p-3 rounded-default border border-border-subtle bg-surface-subtle flex flex-wrap items-center justify-between gap-2 text-xs" aria-label="Salvar progresso com conta gratuita"><span class="inline-flex items-center gap-2 text-content-secondary min-w-0">${renderIconSvg('inbox', { size: 15, className: 'shrink-0 text-accent' })}<span>3 sessões registradas! Crie sua conta grátis para receber o resumo semanal por e-mail.</span></span><button class="btn tonal small shrink-0" type="button" data-delegated-click="openAccountModal()">Criar conta grátis</button></aside>`
    : '';
  const next = model.plan
    ? `<p>${model.plan.continues ? 'Falta desta atividade' : 'Próxima atividade do plano'}: <strong>${escapeHtml(model.plan.label)}</strong></p>${model.plan.suggestion ? `<p>Depois do plano, o diagnóstico sugere: ${escapeHtml(model.plan.suggestion)}</p>` : ''}${actionCluster}${accountInvite}`
    : model.next
      ? `<p>${model.next.changed ? 'Nova prioridade' : 'Sua prioridade principal continua sendo'}: <strong>${escapeHtml(model.next.label)}</strong></p>${actionCluster}${accountInvite}`
      : model.simulation
        ? '<p>Complete os resultados do simulado para atualizar sua próxima prioridade.</p>'
        : `<p>Consulte a Sugestão do diagnóstico para continuar.</p>${actionCluster}${accountInvite}`;
  return `<strong>Sessão registrada</strong><p>${escapeHtml(model.type)} · ${escapeHtml(model.subject)}${model.topic ? ` · ${escapeHtml(model.topic)}` : ''} · ${escapeHtml(model.duration)}${questionSummary}</p>${renderLedger(model.ledger)}${renderDayClosed(model.dayClosed)}${renderEffects(model.effects)}${renderAchievement(model.achievement, escapeHtml)}<small>Seus indicadores foram atualizados.</small>${next}`;
}
