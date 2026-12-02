import { HtmlSlot } from '../../components/HtmlSlot.js';
import { Icon } from '../../primitives/icon.js';

export function StudyRecommendationEmptyView({
  timerNoticeHtml,
  outcomeHtml,
  message,
  tab,
  label,
  excludedHtml,
  historyHtml,
}: {
  timerNoticeHtml: string;
  outcomeHtml: string;
  message: string;
  tab: string;
  label: string;
  excludedHtml: string;
  historyHtml: string;
}) {
  return (
    <>
      {timerNoticeHtml && <HtmlSlot html={timerNoticeHtml} />}
      {outcomeHtml && <HtmlSlot html={outcomeHtml} />}
      <div class="empty-state empty-state--compact recommendation-empty-state" role="status">
        <strong>Nenhuma recomendação disponível</strong>
        <p>{message}</p>
        <button class="btn ghost small" data-delegated-click={`navigateKpi('${tab}')`}>
          {label}
        </button>
      </div>
      {excludedHtml && <HtmlSlot html={excludedHtml} />}
      {historyHtml && <HtmlSlot html={historyHtml} />}
    </>
  );
}

export function WeeklyReplanDefaultView({
  latest,
  formatPlanMinutes,
}: {
  latest?: {
    id: string;
    undoneAt?: string | null;
    status?: string;
    redistributedMinutes?: number;
    discardedMinutes?: number;
    changes?: unknown[];
  };
  formatPlanMinutes: (minutes: number) => string;
}) {
  return (
    <>
      {latest && (
        <div class="confirmed-plan-note">
          <strong>Último ajuste {latest.undoneAt ? 'desfeito' : 'aplicado'}</strong>
          <span>
            {formatPlanMinutes(latest.redistributedMinutes!)} redistribuídos ·{' '}
            {formatPlanMinutes(latest.discardedMinutes!)} sem capacidade
          </span>
        </div>
      )}
      <div class="study-plan-actions">
        <button class="btn ghost" data-delegated-click="calculateReplanPreview()">
          <Icon name="refresh" size={14} class="icon-inline" /> Redistribuir saldo pendente
        </button>
        {latest && !latest.undoneAt && latest.status !== 'undone' && latest.changes?.length && (
          <button
            class="btn ghost"
            data-delegated-click={`undoPlanAdjustment('${latest.id}')`}
          >
            Desfazer redistribuição
          </button>
        )}
      </div>
    </>
  );
}

export function WeeklyReplanBalancedView() {
  return (
    <>
      <div class="upcoming-empty">
        Sua semana está em equilíbrio. Não há déficit de execução nos planos registrados nesta
        semana.
      </div>
      <button class="btn ghost small" data-delegated-click="clearReplanPreview()">
        Fechar
      </button>
    </>
  );
}

export function WeeklyReplanProposalView({
  proposalHtml,
  hasAllocations,
}: {
  proposalHtml: string;
  hasAllocations: boolean;
}) {
  return (
    <>
      <HtmlSlot html={proposalHtml} />
      <div class="study-plan-actions">
        {hasAllocations && (
          <button class="btn" data-delegated-click="confirmReplan()">
            <Icon name="check" size={14} class="icon-inline" />
            Confirmar redistribuição da semana real
          </button>
        )}
        <button class="btn ghost" data-delegated-click="clearReplanPreview()">
          {hasAllocations ? 'Cancelar' : 'Fechar'}
        </button>
      </div>
    </>
  );
}
