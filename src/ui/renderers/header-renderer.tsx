import type { JSX } from 'preact';
import { mountPreact } from '../preact-mount.js';
import { READINESS_ON_TRACK_MIN } from '../../domain/analytics/approval-metrics.js';
import { readinessPreviewText } from '../../application/analytics/build-header-view-model.js';
import { RingGauge, Sparkline } from '../primitives/charts/charts.js';
import { formatDuration } from '../../core/format-duration.js';

// Each missing readiness factor links to the action that produces its evidence (F8).
export const READINESS_FACTOR_ACTIONS: Readonly<Record<string, string>> = Object.freeze({
  coverage: 'Cobertura: marcar tópicos estudados',
  mastery: 'Domínio: registrar questões',
  retention: 'Retenção: fazer uma revisão',
  consistency: 'Consistência: estudar hoje',
  simulations: 'Simulados: registrar um simulado',
});

function ReadinessSubContent({ readiness }: { readiness: Record<string, any> }): JSX.Element {
  const missing: string[] = readiness.missingFactors || [];
  const lead =
    readiness.value == null
      ? readiness.availableFactors
        ? 'Ainda sem evidência suficiente'
        : 'Aguardando evidências'
      : `Evidência do índice: ${String(readiness.confidence).toLowerCase()}`;
  const [, mm, dd] = String(readiness.closeDate || '').split('-');
  const close =
    readiness.preview != null && dd ? (
      <>
        <span class="readiness-close-note">
          Fechamento de {dd}/{mm}
        </span>
      </>
    ) : null;
  // Um número só à vista: a prévia do dia fica na dobra, para não competir com o fechamento.
  const preview = close ? (
    <strong class="readiness-today">
      {readinessPreviewText(readiness.preview, readiness.value)}
    </strong>
  ) : null;

  const evidence = `${lead} · ${readiness.availableFactors} de ${readiness.totalFactors} fatores disponíveis`;
  if (!missing.length && !close) return <>{evidence}</>;

  const actions = missing.filter(key => READINESS_FACTOR_ACTIONS[key]);
  // Without a number the figure already says how many are missing.
  const count =
    readiness.value == null
      ? ''
      : ` · faltam ${missing.length} de ${readiness.totalFactors} fatores`;

  // Folded so the first screen keeps the next action in view; each factor stays one click away.
  return (
    <>
      {close}
      {missing.length > 0 && (
        <span>
          {lead}
          {count}
        </span>
      )}
      <details class="readiness-factors">
        <summary>{missing.length ? 'Como liberar os fatores' : 'Detalhes do índice'}</summary>
        {preview}
        {missing.length ? (
          <ul class="readiness-factor-actions">
            {actions.map(key => (
              <li key={key}>
                <button
                  type="button"
                  class="readiness-factor-action"
                  data-delegated-click={`unlockReadinessFactor('${key}')`}
                >
                  {READINESS_FACTOR_ACTIONS[key]}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          evidence
        )}
      </details>
    </>
  );
}

export function renderHeroHeader(model: Record<string, any>, { document }: any) {
  const readiness = model.readiness;
  const stats = model.stats;
  const figure = document.getElementById('balanceFigure');
  // Without a number, the figure says what is missing instead of a blank "—/100" (F8).
  const missing = (readiness.missingFactors || []).length;
  mountPreact(
    readiness.value == null && missing ? (
      <span class="balance-missing">
        aguardando dados: faltam {missing} de {readiness.totalFactors}
      </span>
    ) : (
      <>
        {readiness.value ?? '—'}
        <span>/100</span>
      </>
    ),
    figure
  );
  // Amber is reserved for attention: only below the on-track band.
  figure.classList?.toggle(
    'is-on-track',
    readiness.value != null && readiness.value >= READINESS_ON_TRACK_MIN
  );
  figure.classList?.toggle('is-empty', readiness.value == null);

  const ring = document.getElementById('balanceRing');
  if (ring) {
    mountPreact(
      <RingGauge
        value={readiness.value}
        target={READINESS_ON_TRACK_MIN}
        label="Índice de prontidão"
        size={56}
        showValue={false}
      />,
      ring
    );
  }

  const trend = document.getElementById('balanceTrend');
  // Sem 2 pontos de prontidão não há tendência: o gráfico diz "histórico insuficiente" e o rótulo "8 semanas" sai.
  const trendPoints = (model.readinessTrend || []).filter(
    (value: unknown) => value != null && Number.isFinite(Number(value))
  ).length;
  if (trend) {
    mountPreact(
      <>
        <Sparkline
          values={model.readinessTrend || []}
          label="Prontidão nas últimas 8 semanas"
          unit="pontos"
        />
        {trendPoints >= 2 && <small>8 semanas</small>}
      </>,
      trend
    );
  }

  mountPreact(<ReadinessSubContent readiness={readiness} />, document.getElementById('balanceSub'));
  document.getElementById('statSubjects').textContent = stats.subjects;
  document.getElementById('statContent').textContent = stats.contentPercent + '%';
  document.getElementById('statAndamento').textContent = stats.inProgress;
  document.getElementById('statConcluido').textContent = stats.completed;
  document.getElementById('statRevisoes').textContent = stats.upcomingReviews;

  const statStreakEl = document.getElementById('statStreak');
  if (statStreakEl) {
    statStreakEl.textContent = `${model.streak.days} ${model.streak.days === 1 ? 'dia' : 'dias'}`;
    if (model.streak?.rollingWeeksSummary) {
      statStreakEl.title = model.streak.rollingWeeksSummary;
    }
  }

  const statement = document.querySelector?.('.statement');
  const isFirstRun =
    Number(stats?.subjects || 0) === 0 && readiness?.value == null && !model?.exam?.date;
  if (statement) {
    statement.toggleAttribute?.('data-first-run', isFirstRun);
    const body = statement.querySelector?.('.statement-body');
    if (body) body.hidden = isFirstRun;
    const countdown = document.getElementById('examCountdownBlock');
    if (countdown) countdown.hidden = isFirstRun;
  }
}

export function renderCompactHeader(model: Record<string, any>, { document, formatDate }: any) {
  const compactReadiness = document.getElementById('compactReadiness');
  compactReadiness.textContent =
    model.readiness.value == null ? '—' : model.readiness.value + '/100';
  // "Prontidão —" sem número é só um termo a mais para quem ainda não tem dados.
  if (compactReadiness.parentElement)
    compactReadiness.parentElement.hidden = model.readiness.value == null;
  // O saldo é o último fechamento: a data diz de quando é o número, como no cabeçalho completo.
  const close = document.getElementById('compactReadinessClose');
  if (close) {
    const [, mm, dd] = String(model.readiness.closeDate || '').split('-');
    close.textContent = dd ? `fech. ${dd}/${mm}` : '';
    close.title = dd ? `Último fechamento em ${dd}/${mm}` : '';
    close.hidden = !dd;
  }
  const exam = document.getElementById('compactExamDate');
  exam.textContent = model.exam.date ? formatDate(model.exam.date) : '';
  exam.hidden = !model.exam.date;
  document.getElementById('compactPlanNumber').textContent = model.plan.number;
  // The streak only shows once there is one; a 0-day flame reads as a reproach, not a nudge.
  const streak = document.getElementById('compactStreak');
  if (streak) {
    const days = Number(model.streak?.days) || 0;
    streak.hidden = days < 1;
    document.getElementById('compactStreakDays').textContent = String(days);
    document.getElementById('compactStreakUnit').textContent = days === 1 ? 'dia' : 'dias';
    const label = document.getElementById('compactStreakLabel');
    if (label) {
      const base = `${days === 1 ? 'dia' : 'dias'} de sequência`;
      label.textContent = model.streak?.rollingWeeksSummary
        ? `${base} · ${model.streak.rollingWeeksSummary}`
        : base;
    }
  }
  renderCompactToday(model.todayStudy, document);
}

/**
 * Tempo estudado hoje contra a meta de horas do dia, sempre à vista no cabeçalho fixo.
 * Sem meta e sem estudo some: um anel vazio sem meta não diz nada.
 */
export function renderCompactToday(
  todayStudy: { seconds?: number; goalSeconds?: number } | undefined,
  document: Pick<Document, 'getElementById'>
) {
  const box = document.getElementById('compactToday');
  if (!box) return;
  const seconds = Math.max(0, Number(todayStudy?.seconds) || 0);
  const goal = Math.max(0, Number(todayStudy?.goalSeconds) || 0);
  box.hidden = goal === 0 && seconds === 0;
  if (box.hidden) return;
  const pct = goal ? Math.min(100, Math.round((seconds / goal) * 100)) : 100;
  const studied = formatDuration(seconds);
  const goalText = goal ? formatDuration(goal) : '';
  const value = document.getElementById('compactTodayValue');
  if (value) value.textContent = studied;
  document.getElementById('compactTodayRing')?.style?.setProperty('--today-pct', String(pct));
  box.classList?.toggle('is-met', goal > 0 && seconds >= goal);
  const label = goal
    ? `Hoje: ${studied} de ${goalText} da meta (${pct}%)`
    : `Hoje: ${studied} estudados`;
  const sr = document.getElementById('compactTodayLabel');
  if (sr) sr.textContent = label;
  box.title = label;
}
