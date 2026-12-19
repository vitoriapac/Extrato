import { compareReadinessSnapshots } from '../analytics/build-readiness-evolution.js';

export function buildSessionResultViewModel(
  session: Record<string, any>,
  nextPriority: Record<string, any> | null | undefined,
  priorityChanged: boolean,
  {
    subjectName,
    topicName,
    formatMinutes,
    day = null,
    planNext = null,
    outcome = null,
    formatDate = (iso: string) => iso,
    isFirstSession = false,
    isAuthenticated = false,
    sessionsCount = null,
  }: any = {}
) {
  const typeLabels: Record<string, string> = {
    study: 'Estudo teórico',
    review: 'Revisão',
    questions: 'Questões',
    simulation: 'Simulado',
  };
  const subject = session.subjectId ? subjectName(session.subjectId) : 'Sem disciplina';
  const topic = session.topicId ? topicName(session.topicId) : null;
  const questions =
    session.questionsResolved > 0
      ? {
          resolved: session.questionsResolved,
          correct: session.correctAnswers,
          accuracy: Math.round((session.correctAnswers / session.questionsResolved) * 100),
        }
      : null;
  const minutes = Math.round(session.durationSeconds / 60);
  // Today's statement moves only when the day progress before and after the save is known.
  // A session too short to credit a whole minute posts what was actually done instead of "+0min".
  const changed = (before: unknown, after: unknown) =>
    before === after ? null : { before, after };
  const seconds = `${Math.max(0, Math.round(Number(session.durationSeconds) || 0))} s`,
    duration = minutes > 0 ? formatMinutes(minutes) : seconds;
  const credit =
    minutes > 0
      ? `+${duration}`
      : questions
        ? `+${questions.resolved} ${questions.resolved === 1 ? 'questão' : 'questões'}`
        : `+${seconds}`;
  const ledger =
    day?.before && day?.after
      ? {
          credit,
          detail: minutes === 0 && questions ? `${questions.accuracy}% de acerto` : null,
          studied: changed(
            formatMinutes(Math.round(day.before.studiedMinutes)),
            formatMinutes(Math.round(day.after.studiedMinutes))
          ),
          plan:
            day.after.progress == null
              ? null
              : changed(`${day.before.progress ?? 0}%`, `${day.after.progress}%`),
          completed:
            day.after.completedActivities > day.before.completedActivities
              ? { done: day.after.completedActivities, total: day.total }
              : null,
        }
      : null;
  // The day closes once, on the session that finishes the last planned activity.
  const total = Number(day?.total) || 0;
  const dayClosed =
    ledger &&
    total > 0 &&
    day.after.completedActivities >= total &&
    day.before.completedActivities < total
      ? {
          activities: total,
          studied: formatMinutes(Math.round(day.after.studiedMinutes)),
          planned:
            Number(day.after.plannedMinutes) > 0
              ? formatMinutes(Math.round(day.after.plannedMinutes))
              : null,
        }
      : null;
  return {
    sessionId: session.id || null,
    dayClosed,
    type: typeLabels[session.type] || 'Sessão',
    subject,
    topic,
    subjectId: session.subjectId || null,
    topicId: session.topicId || null,
    rawType: session.type || 'study',
    questions,
    ledger,
    effects: sessionEffects(outcome, formatDate, day, formatMinutes),
    duration,
    // A pending plan item is the next step; the engine's pick is only a suggestion when it points elsewhere.
    plan: planNext
      ? {
          label: `${planNext.subjectName || 'Disciplina'} — ${planNext.topicName || 'Sem tópico'} · ${formatMinutes(Math.ceil(planNext.remainingSeconds / 60))}`,
          // Atividade já começada (parcial): o passo seguinte é continuar a mesma, não "a próxima".
          continues: Number(planNext.executedSeconds) > 0,
          // Iniciante (menos de 10 sessões) vê só o plano; a sugestão do motor é ruído nessa fase.
          suggestion:
            !(sessionsCount != null && sessionsCount < 10) &&
            nextPriority &&
            !(
              nextPriority.subjectId === planNext.subjectId &&
              nextPriority.topicId === planNext.topicId
            )
              ? `${nextPriority.subjectName} — ${nextPriority.topicName}`
              : null,
        }
      : null,
    next:
      !planNext && nextPriority
        ? {
            label: `${nextPriority.subjectName} — ${nextPriority.topicName} · ${formatMinutes(nextPriority.estimatedMinutes)}`,
            changed: Boolean(priorityChanged),
          }
        : null,
    simulation: session.type === 'simulation',
    isFirstSession: Boolean(isFirstSession),
    isAuthenticated: Boolean(isAuthenticated),
    // Convite à conta na 3ª sessão, quando o hábito começou; na 1ª ele disputava com o resultado.
    inviteAccount: sessionsCount === 3 && !isAuthenticated,
  };
}

/** What the save changed beyond today's statement: readiness and reviews it scheduled. */
function sessionEffects(
  outcome: any,
  formatDate: (iso: string) => string,
  day: any,
  formatMinutes: (minutes: number) => string
) {
  if (!outcome) return null;
  const planned = Number(day?.after?.plannedMinutes) || 0;
  const studiedRaw = Number(day?.after?.studiedMinutes) || 0;
  const studiedRounded = Math.round(studiedRaw);
  const studiedLabel =
    studiedRaw > 0 && studiedRounded === 0 ? '< 1 min' : formatMinutes(studiedRounded);
  const goal = planned
    ? `${studiedLabel} de ${formatMinutes(planned)}${studiedRaw >= planned ? ' · cumprida' : ''}`
    : null;
  const { before: rawBefore, after: rawAfter } = outcome.readiness || {};
  const before = typeof rawBefore === 'object' && rawBefore !== null ? rawBefore.value : rawBefore;
  const after = typeof rawAfter === 'object' && rawAfter !== null ? rawAfter.value : rawAfter;
  const comparison =
    rawBefore && rawAfter && typeof rawBefore === 'object' && typeof rawAfter === 'object'
      ? compareReadinessSnapshots({ ...rawBefore, score: before }, { ...rawAfter, score: after })
      : null;
  const readiness =
    after == null
      ? null
      : before == null
        ? { text: `${after}/100`, delta: null }
        : comparison && comparison.state !== 'comparable'
          ? { text: `${after}/100`, delta: null, reason: comparison.reason }
          : {
              text: `${before} → ${after}/100`,
              delta: after - before,
              ...(comparison
                ? {
                    factors: comparison.factors.filter(item => item.delta !== 0),
                    confidence: rawAfter.confidenceLabel,
                  }
                : {}),
            };
  const dates: string[] = outcome.reviewDates || [];
  const reviews = dates.length
    ? {
        count: dates.length,
        text: `${dates.length} ${dates.length === 1 ? 'revisão' : 'revisões'} · próxima em ${formatDate(dates[0])}`,
      }
    : null;
  return readiness || reviews || goal ? { readiness, reviews, goal } : null;
}
