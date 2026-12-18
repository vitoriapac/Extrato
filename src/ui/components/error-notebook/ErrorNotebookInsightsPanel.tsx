import type { ErrorNotebookAnalyticsReport } from '../../../domain/notebook/error-notebook-analytics.js';
import { Badge } from '../../primitives/badge.js';
import { Button } from '../../primitives/button.js';
import { Icon } from '../../primitives/icon.js';
import { ERROR_CATEGORY_LABELS } from './error-notebook-constants.js';

export interface ErrorNotebookInsightsPanelProps {
  report: ErrorNotebookAnalyticsReport;
  canUseAnalyticsPro: boolean;
  onUnlockAnalytics?: () => void;
  onTrainTopic: (subjectId: string, topicId: string) => void;
  onFilterByNorm?: (normGroup: string) => void;
  onFilterByBanca?: (banca: string) => void;
  onFilterLeeches?: () => void;
  onCreateFirstCard?: () => void;
}

/**
 * Painel declarativo "Raio-X do Caderno de Erros".
 * Mostra taxa de cura e prioridades para todos e análises detalhadas por causa/banca/norma no Pro.
 */
export function ErrorNotebookInsightsPanel({
  report,
  canUseAnalyticsPro,
  onUnlockAnalytics,
  onTrainTopic,
  onFilterByNorm,
  onFilterByBanca,
  onFilterLeeches,
  onCreateFirstCard,
}: ErrorNotebookInsightsPanelProps) {
  const {
    cureMetrics,
    sameTrapMetrics,
    causeBreakdown,
    bancaHotspots,
    normativeHotspots,
    topicHotspots,
  } = report;

  if (cureMetrics.totalCards === 0) {
    return (
      <div class="text-center py-12 px-4 rounded-default border border-dashed border-border-default bg-surface-card space-y-3">
        <h3 class="text-base font-semibold text-content-primary m-0">
          Raio-X aguardando seus primeiros cards de erro
        </h3>
        <p class="text-xs text-content-secondary max-w-md mx-auto m-0">
          Cadastre e revise seus erros para descobrir quais bancas, normas e armadilhas cognitivas
          mais derrubam seu desempenho.
        </p>
        {onCreateFirstCard && (
          <Button variant="primary" size="small" iconLeft="plus" onClick={onCreateFirstCard}>
            Criar primeiro card
          </Button>
        )}
      </div>
    );
  }

  const visibleTopicHotspots = canUseAnalyticsPro
    ? topicHotspots.slice(0, 5)
    : topicHotspots.slice(0, 2);

  return (
    <div class="space-y-5" data-testid="error-notebook-insights">
      {/* KPIs principais (Free + Pro) */}
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div class="p-card rounded-default border border-border-default bg-surface-card space-y-1">
          <span class="text-content-secondary block font-medium">Taxa de cura (14+ dias)</span>
          <strong class="text-xl font-mono tabular-nums text-green block">
            {cureMetrics.cureRatePct === null ? '—' : `${cureMetrics.cureRatePct}%`}
          </strong>
          <span class="text-content-tertiary block">
            {cureMetrics.matureCount > 0
              ? `${cureMetrics.curedCount} de ${cureMetrics.matureCount} cards maduros`
              : 'Aguarda cards com 14+ dias'}
          </span>
        </div>

        <div class="p-card rounded-default border border-border-default bg-surface-card space-y-1">
          <span class="text-content-secondary block font-medium">Retenção nas revisões</span>
          <strong class="text-xl font-mono tabular-nums text-brand-secondary block">
            {cureMetrics.overallReviewAccuracyPct === null
              ? '—'
              : `${cureMetrics.overallReviewAccuracyPct}%`}
          </strong>
          <span class="text-content-tertiary block">
            {cureMetrics.totalReviewAttempts}{' '}
            {cureMetrics.totalReviewAttempts === 1 ? 'tentativa avaliada' : 'tentativas avaliadas'}
          </span>
        </div>

        <div class="p-card rounded-default border border-border-default bg-surface-card space-y-1">
          <span class="text-content-secondary block font-medium">Gargalos ativos (4+ quedas)</span>
          <strong class="text-xl font-mono tabular-nums text-red block">
            {cureMetrics.activeLeechCount}
          </strong>
          {cureMetrics.activeLeechCount > 0 && onFilterLeeches ? (
            <button
              type="button"
              onClick={onFilterLeeches}
              class="text-brand-secondary font-medium hover:underline cursor-pointer p-0 bg-transparent border-0 text-xs"
            >
              Ver gargalos no catálogo
            </button>
          ) : (
            <span class="text-content-tertiary block">
              {cureMetrics.suspendedCount} suspenso(s)
            </span>
          )}
        </div>

        <div class="p-card rounded-default border border-border-default bg-surface-card space-y-1">
          <span class="text-content-secondary block font-medium">Mesma alternativa errada</span>
          <strong class="text-xl font-mono tabular-nums text-amber block">
            {sameTrapMetrics.sameTrapRatePct === null ? '—' : `${sameTrapMetrics.sameTrapRatePct}%`}
          </strong>
          <span class="text-content-tertiary block">
            {sameTrapMetrics.evaluatedWrongPicks > 0
              ? `${sameTrapMetrics.repeatedOriginalMarkCount} de ${sameTrapMetrics.evaluatedWrongPicks} erros com letra marcada`
              : 'Registre alternativas para medir'}
          </span>
        </div>
      </div>

      {/* Onde treinar primeiro */}
      <section class="rounded-default border border-border-default bg-surface-card p-panel space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Icon name="route" size={16} class="text-brand-secondary shrink-0" />
            <h3 class="text-sm font-semibold text-content-primary m-0">
              Onde atacar primeiro (peso no edital × pendências)
            </h3>
          </div>
          {!canUseAnalyticsPro && topicHotspots.length > 2 && (
            <Badge variant="info" icon="lock">
              Prévia Free (2 de {topicHotspots.length})
            </Badge>
          )}
        </div>

        {visibleTopicHotspots.length === 0 ? (
          <p class="text-xs text-content-secondary m-0">
            Nenhum tópico ativo pendente ou em fixação no momento.
          </p>
        ) : (
          <div class="space-y-2">
            {visibleTopicHotspots.map(item => (
              <div
                key={`${item.subjectId}|${item.topicId}`}
                class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-default border border-border-subtle bg-surface-subtle text-xs"
              >
                <div class="space-y-0.5">
                  <strong class="text-content-primary block">
                    {item.subjectName} · {item.topicName}
                  </strong>
                  <span class="text-content-secondary block font-mono tabular-nums">
                    {item.pendingOrReviewingCount} pendente(s) · {item.leechCount} gargalo(s) · peso{' '}
                    {item.subjectWeight}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="small"
                  iconLeft="cards"
                  onClick={() => onTrainTopic(item.subjectId, item.topicId)}
                >
                  Treinar no Deck
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Análises aprofundadas (Pro) */}
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Causas Cognitivas */}
        <section class="rounded-default border border-border-default bg-surface-card p-panel space-y-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-content-primary m-0 flex items-center gap-1.5">
              <Icon name="alert-triangle" size={15} class="text-amber shrink-0" />
              <span>Reincidência por causa</span>
            </h3>
            {!canUseAnalyticsPro && (
              <Badge variant="info" icon="lock">
                Pro
              </Badge>
            )}
          </div>
          {causeBreakdown.length === 0 ? (
            <p class="text-content-secondary m-0">Sem causas registradas.</p>
          ) : (
            <ul class="m-0 p-0 list-none space-y-2">
              {(canUseAnalyticsPro ? causeBreakdown : causeBreakdown.slice(0, 1)).map(row => (
                <li
                  key={row.category}
                  class="flex items-center justify-between gap-2 border-b border-border-subtle pb-1.5 last:border-0"
                >
                  <span class="text-content-primary font-medium">
                    {row.category === 'sem_categoria'
                      ? 'Sem causa'
                      : ERROR_CATEGORY_LABELS[row.category] || row.category}
                  </span>
                  <span class="font-mono tabular-nums text-content-secondary">
                    {row.cardCount} cards
                    {row.failureRatePct !== null ? ` · ${row.failureRatePct}% erro` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Armadilhas por Banca */}
        <section class="rounded-default border border-border-default bg-surface-card p-panel space-y-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-content-primary m-0 flex items-center gap-1.5">
              <Icon name="building-bank" size={15} class="text-brand-secondary shrink-0" />
              <span>Bancas mais críticas</span>
            </h3>
            {!canUseAnalyticsPro && (
              <Badge variant="info" icon="lock">
                Pro
              </Badge>
            )}
          </div>
          {bancaHotspots.length === 0 ? (
            <p class="text-content-secondary m-0">Preencha a banca nos cards para comparar.</p>
          ) : (
            <ul class="m-0 p-0 list-none space-y-2">
              {(canUseAnalyticsPro ? bancaHotspots.slice(0, 5) : bancaHotspots.slice(0, 1)).map(
                row => (
                  <li
                    key={row.banca}
                    class="flex items-center justify-between gap-2 border-b border-border-subtle pb-1.5 last:border-0"
                  >
                    <button
                      type="button"
                      disabled={!canUseAnalyticsPro || !onFilterByBanca}
                      onClick={() => onFilterByBanca?.(row.banca)}
                      class="text-left font-medium text-content-primary hover:underline disabled:no-underline disabled:cursor-default cursor-pointer p-0 bg-transparent border-0"
                    >
                      {row.banca}
                      {row.isExamBanca ? ' (sua prova)' : ''}
                    </button>
                    <span class="font-mono tabular-nums text-content-secondary">
                      {row.pendingOrReviewingCount} pend. · {row.leechCount} garg.
                    </span>
                  </li>
                )
              )}
            </ul>
          )}
        </section>

        {/* Normas / Súmulas */}
        <section class="rounded-default border border-border-default bg-surface-card p-panel space-y-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-content-primary m-0 flex items-center gap-1.5">
              <Icon name="scale" size={15} class="text-green shrink-0" />
              <span>Normas e súmulas</span>
            </h3>
            {!canUseAnalyticsPro && (
              <Badge variant="info" icon="lock">
                Pro
              </Badge>
            )}
          </div>
          {normativeHotspots.length === 0 ? (
            <p class="text-content-secondary m-0">
              Informe referências (ex.: CF art. 37) para mapear diplomas.
            </p>
          ) : (
            <ul class="m-0 p-0 list-none space-y-2">
              {(canUseAnalyticsPro
                ? normativeHotspots.slice(0, 5)
                : normativeHotspots.slice(0, 1)
              ).map(row => (
                <li
                  key={row.group}
                  class="flex items-center justify-between gap-2 border-b border-border-subtle pb-1.5 last:border-0"
                >
                  <button
                    type="button"
                    disabled={!canUseAnalyticsPro || !onFilterByNorm}
                    onClick={() => onFilterByNorm?.(row.group)}
                    class="text-left font-medium text-content-primary hover:underline disabled:no-underline disabled:cursor-default cursor-pointer p-0 bg-transparent border-0"
                  >
                    {row.group}
                  </button>
                  <span class="font-mono tabular-nums text-content-secondary">
                    {row.pendingOrReviewingCount} pend. / {row.cardCount}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {!canUseAnalyticsPro && onUnlockAnalytics && (
        <div class="rounded-default border border-accent bg-info-bg p-card flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="space-y-0.5">
            <strong class="text-content-primary block">
              Raio-X completo de causas, bancas e diplomas normativos no Plano Pro
            </strong>
            <span class="text-content-secondary block">
              No gratuito você vê os indicadores gerais e o topo das prioridades.
            </span>
          </div>
          <Button variant="primary" size="small" iconLeft="lock" onClick={onUnlockAnalytics}>
            Desbloquear Raio-X no Pro
          </Button>
        </div>
      )}
    </div>
  );
}
