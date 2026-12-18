import type {
  FlashcardSessionSummary,
  SessionSubjectAllocation,
} from '../../../domain/notebook/flashcard-review-session.js';
import { Badge } from '../../primitives/badge.js';
import { Button } from '../../primitives/button.js';
import { Icon } from '../../primitives/icon.js';

export interface ErrorFlashcardSessionSummaryProps {
  summary: FlashcardSessionSummary;
  timeLogged: boolean;
  canUndo: boolean;
  hasFilteredCards: boolean;
  onUndoLast?: () => void;
  onLogSessionTime?: (allocations: SessionSubjectAllocation[], totalMinutes: number) => void;
  onRestartFiltered?: () => void;
  onOpenCatalog: () => void;
}

export function ErrorFlashcardSessionSummary({
  summary,
  timeLogged,
  canUndo,
  hasFilteredCards,
  onUndoLast,
  onLogSessionTime,
  onRestartFiltered,
  onOpenCatalog,
}: ErrorFlashcardSessionSummaryProps) {
  const canLogTime =
    Boolean(onLogSessionTime) &&
    summary.suggestedMinutes > 0 &&
    summary.subjectAllocations.length > 0;

  return (
    <div
      class="max-w-2xl mx-auto rounded-default border border-border-default bg-surface-card p-panel space-y-5"
      data-testid="error-notebook-session-summary"
    >
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
        <div class="space-y-1">
          <span class="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-green">
            <Icon name="circle-check" size={16} />
            <span>Bateria concluída</span>
          </span>
          <h3 class="text-lg font-display font-semibold text-content-primary m-0">
            Resumo da sessão no Caderno de Erros
          </h3>
          <p class="text-xs text-content-secondary m-0">
            Todos os cartões da fila atual foram consolidados para hoje.
          </p>
        </div>

        {canUndo && onUndoLast && (
          <Button variant="ghost" size="small" iconLeft="arrow-back-up" onClick={onUndoLast}>
            Desfazer última resposta
          </Button>
        )}
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div class="p-3 rounded-default border border-border-subtle bg-surface-subtle">
          <span class="text-content-secondary block">Cartões revisados</span>
          <strong class="text-lg font-mono tabular-nums text-content-primary mt-1 block">
            {summary.uniqueReviewedCount}
          </strong>
        </div>
        <div class="p-3 rounded-default border border-border-subtle bg-surface-subtle">
          <span class="text-content-secondary block">Retenção na 1ª</span>
          <strong class="text-lg font-mono tabular-nums text-brand-secondary mt-1 block">
            {summary.retentionPct}%
          </strong>
        </div>
        <div class="p-3 rounded-default border border-border-subtle bg-surface-subtle">
          <span class="text-content-secondary block">Dominados hoje</span>
          <strong class="text-lg font-mono tabular-nums text-green mt-1 block">
            {summary.promotedToMasteredCount}
          </strong>
        </div>
        <div class="p-3 rounded-default border border-border-subtle bg-surface-subtle">
          <span class="text-content-secondary block">Chutes / Armadilhas</span>
          <strong class="text-lg font-mono tabular-nums text-amber mt-1 block">
            {summary.guessCount + summary.sameTrapCount}
          </strong>
        </div>
      </div>

      {(summary.guessCount > 0 || summary.sameTrapCount > 0 || summary.newLeechesCount > 0) && (
        <div class="rounded-default border border-border-subtle bg-amber-bg p-3 text-xs text-content-primary flex flex-wrap items-center gap-2">
          <Icon name="alert-triangle" size={14} class="text-amber shrink-0" />
          <span>
            {summary.sameTrapCount > 0
              ? `${summary.sameTrapCount} reincidência(s) na mesma alternativa do erro original. `
              : ''}
            {summary.guessCount > 0
              ? `${summary.guessCount} acerto(s) marcados como chute voltaram para amanhã. `
              : ''}
            {summary.newLeechesCount > 0
              ? `${summary.newLeechesCount} card(s) viraram gargalo (4+ recaídas): vale reescrever ou revisar a teoria.`
              : ''}
          </span>
        </div>
      )}

      <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-subtle">
        <div>
          {timeLogged ? (
            <Badge variant="success" icon="circle-check">
              {summary.suggestedMinutes} min registrados no Extrato
            </Badge>
          ) : canLogTime ? (
            <Button
              variant="primary"
              size="small"
              iconLeft="clock"
              onClick={() =>
                onLogSessionTime?.(summary.subjectAllocations, summary.suggestedMinutes)
              }
            >
              Registrar {summary.suggestedMinutes} min de revisão no Extrato
            </Button>
          ) : null}
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {hasFilteredCards && onRestartFiltered && (
            <Button variant="secondary" size="small" onClick={onRestartFiltered}>
              Treinar todos filtrados
            </Button>
          )}
          <Button variant="ghost" size="small" onClick={onOpenCatalog}>
            Ver Catálogo Completo
          </Button>
        </div>
      </div>
    </div>
  );
}
