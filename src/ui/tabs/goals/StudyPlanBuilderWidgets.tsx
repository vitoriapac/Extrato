import { Collapsible } from '../../primitives/collapsible.js';
import { PlanRoadmap } from './PlanRoadmap.js';

export function HtmlFragment({ html }: { html: string }) {
  return <div class="contents" dangerouslySetInnerHTML={{ __html: html }} />;
}

function PreviewHeading({ title }: { title: string }) {
  return (
    <h4 tabIndex={-1} data-plan-preview-title="">
      {title}
    </h4>
  );
}

export interface AdaptiveHistoryEntry {
  id: string;
  planId?: string;
  status: string;
  createdAt?: string;
  sourceSubjectId?: string;
  sourceName?: string;
  sourceBefore?: number;
  sourceAfter?: number;
  targetSubjectId?: string;
  targetName?: string;
  targetBefore?: number;
  targetAfter?: number;
  reasons?: string[];
  explanationSnapshot?: unknown;
}

export function AdaptivePlanningHistory({
  entries,
  labels,
  latestPlanId,
  formatMinutes,
  getSubjectName,
  renderExplanationHtml,
}: {
  entries: AdaptiveHistoryEntry[];
  labels: Record<string, string>;
  latestPlanId?: string;
  formatMinutes: (minutes: number) => string;
  getSubjectName?: (id: string) => string;
  renderExplanationHtml: (snapshot: unknown) => string;
}) {
  return (
    <Collapsible
      className="adaptive-history"
      title={`Histórico de adaptações (${entries.length})`}
      keepMounted
    >
      {entries.length ? (
        <ol>
          {entries.map(item => {
            const sourceLabel =
              item.sourceName ||
              (getSubjectName && item.sourceSubjectId
                ? getSubjectName(item.sourceSubjectId)
                : item.sourceSubjectId);
            const targetLabel =
              item.targetName ||
              (getSubjectName && item.targetSubjectId
                ? getSubjectName(item.targetSubjectId)
                : item.targetSubjectId);
            const createdLabel = item.createdAt
              ? new Date(item.createdAt).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })
              : '';
            const explanationHtml = renderExplanationHtml(item.explanationSnapshot);

            return (
              <li key={item.id}>
                <div>
                  <strong>{labels[item.status] || item.status}</strong>
                  <small>{createdLabel}</small>
                </div>
                <p>
                  {sourceLabel} {formatMinutes(item.sourceBefore!)} →{' '}
                  {formatMinutes(item.sourceAfter!)} · {targetLabel}{' '}
                  {formatMinutes(item.targetBefore!)} → {formatMinutes(item.targetAfter!)}
                </p>
                <small>
                  {item.reasons?.join(' ') || 'Redistribuição proposta pelos indicadores disponíveis.'}
                </small>
                {explanationHtml && <HtmlFragment html={explanationHtml} />}
                {item.status === 'applied' && latestPlanId === item.planId && (
                  <button
                    class="btn ghost small"
                    type="button"
                    data-delegated-click={`revertAdaptivePlanningDecision('${item.id}')`}
                  >
                    Reverter ajuste
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p>Nenhuma decisão de adaptação registrada.</p>
      )}
    </Collapsible>
  );
}

export interface DailyPlanPreviewDay {
  date: string;
  plannedMinutes: number;
  flexMinutes: number;
  items: unknown[];
}

export interface DailyPlanPreviewModel {
  state: string;
  reason?: string;
  plannedMinutes: number;
  unallocatedMinutes: number;
  replacedReviewMinutes: number;
  window?: {
    availableMinutes: number;
    existingMinutes: number;
    reserveMinutes: number;
  };
  days?: DailyPlanPreviewDay[];
}

export function DailyPlanPreviewView({
  proposal,
  reserveRatio,
  formatDatePt,
  formatPlanMinutes,
}: {
  proposal: DailyPlanPreviewModel;
  reserveRatio: number;
  formatDatePt: (iso: string) => string;
  formatPlanMinutes: (minutes: number) => string;
}) {
  const win = proposal.window;
  const needMinutes = proposal.plannedMinutes + proposal.unallocatedMinutes;

  return (
    <>
      <PreviewHeading title="Prévia dos próximos 7 dias" />
      <div class="study-plan-summary">
        <div>
          <strong>{formatPlanMinutes(needMinutes)}</strong>
          <span>Tempo a distribuir (plano e revisões)</span>
        </div>
        <div>
          <strong>{formatPlanMinutes(proposal.plannedMinutes)}</strong>
          <span>Distribuição proposta</span>
        </div>
        <div>
          <strong>{formatPlanMinutes(proposal.unallocatedMinutes)}</strong>
          <span>Sem espaço nos 7 dias</span>
        </div>
        <div>
          <strong>{Math.round(reserveRatio * 100)}%</strong>
          <span>Reserva mínima</span>
        </div>
      </div>
      {proposal.replacedReviewMinutes > 0 && (
        <p class="helper-text">
          As revisões que vencem na agenda substituem{' '}
          {formatPlanMinutes(proposal.replacedReviewMinutes)} das revisões do plano; o total de
          revisões não passa do maior dos dois.
        </p>
      )}
      {proposal.unallocatedMinutes > 0 && win && (
        <p class="helper-text">
          Cabem {formatPlanMinutes(proposal.plannedMinutes)} dos {formatPlanMinutes(needMinutes)}. A
          disponibilidade dos 7 dias soma {formatPlanMinutes(win.availableMinutes)};{' '}
          {win.existingMinutes > 0
            ? `${formatPlanMinutes(win.existingMinutes)} já estão agendados e `
            : ''}
          {formatPlanMinutes(win.reserveMinutes)} ficam de reserva.{' '}
          <button
            class="btn tertiary"
            type="button"
            data-delegated-click="openAvailabilityAdjust()"
          >
            Ajustar disponibilidade
          </button>
        </p>
      )}
      {proposal.state === 'proposal' ? (
        <>
          <div class="replan-allocations">
            {(proposal.days || []).map(day => (
              <div key={day.date}>
                <strong>{formatDatePt(day.date)}</strong>
                <span>
                  {formatPlanMinutes(day.plannedMinutes)} planejados ·{' '}
                  {formatPlanMinutes(day.flexMinutes)} livres · {day.items.length} atividades
                </span>
              </div>
            ))}
          </div>
          <div class="study-plan-actions">
            <button
              class="btn"
              type="button"
              data-delegated-click="confirmDailyPlanPreview()"
            >
              Confirmar planos diários
            </button>
            <button
              class="btn ghost"
              type="button"
              data-delegated-click="clearDailyPlanPreview()"
            >
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <>
          <div class="upcoming-empty">{proposal.reason}</div>
          <button
            class="btn ghost small"
            type="button"
            data-delegated-click="clearDailyPlanPreview()"
          >
            Fechar
          </button>
        </>
      )}
    </>
  );
}

export function ConfirmedPlanActionsView({
  weeklyPlannedMinutes,
  markedMinutes,
  missingMinutes,
  confirmedAt,
  examDateLabel,
  hasActiveOperation,
  showPhaseProposal,
  showRevertPhaseStrategy,
  phaseCooldownReason,
  phaseViewHtml,
  formatPlanMinutes,
}: {
  weeklyPlannedMinutes: number;
  markedMinutes: number;
  missingMinutes: number;
  confirmedAt: string;
  examDateLabel: string;
  hasActiveOperation: boolean;
  showPhaseProposal: boolean;
  showRevertPhaseStrategy: boolean;
  phaseCooldownReason?: string;
  phaseViewHtml?: string;
  formatPlanMinutes: (minutes: number) => string;
}) {
  return (
    <>
      <div class="confirmed-plan-note">
        <strong>Plano {formatPlanMinutes(weeklyPlannedMinutes)}/semana</strong>
        <span title={`Confirmado em ${confirmedAt}`}>
          com tarefa marcada {formatPlanMinutes(markedMinutes)} ·{' '}
          {missingMinutes > 0 ? `falta marcar ${formatPlanMinutes(missingMinutes)}` : 'tudo marcado'}{' '}
          · prova em {examDateLabel}
        </span>
        {hasActiveOperation && (
          <button
            class="btn tertiary"
            type="button"
            data-delegated-click="undoLatestDailyPlanGeneration()"
          >
            Desfazer última distribuição
          </button>
        )}
        {showPhaseProposal && (
          <button
            class="btn tertiary"
            type="button"
            data-delegated-click="previewPhaseStrategy()"
          >
            Revisar proposta de estratégia
          </button>
        )}
        {showRevertPhaseStrategy && (
          <button
            class="btn tertiary"
            type="button"
            data-delegated-click="revertPhaseStrategy()"
          >
            Reverter última estratégia por fase
          </button>
        )}
      </div>
      <div class="study-plan-actions">
        <button
          class="btn"
          type="button"
          data-delegated-click="calculateDailyPlanPreview()"
        >
          Agendar nos próximos 7 dias
        </button>
        <button
          class="btn tertiary"
          type="button"
          data-delegated-click="calculateStudyPlanPreview()"
        >
          Recalcular plano
        </button>
        <button
          class="btn tertiary"
          type="button"
          data-advanced="Simulador de Cenários — E se?"
          data-advanced-key="e-se"
          data-delegated-click="openWhatIfSimulator()"
        >
          Simular &quot;E se?&quot;
        </button>
      </div>
      {phaseCooldownReason && <p class="helper-text">{phaseCooldownReason}</p>}
      {phaseViewHtml && <HtmlFragment html={phaseViewHtml} />}
    </>
  );
}

export function StudyPlanRoadmapView({
  hasExamDate,
  hasHours,
  hasContent,
  hasPlan,
}: {
  hasExamDate: boolean;
  hasHours: boolean;
  hasContent: boolean;
  hasPlan: boolean;
}) {
  return (
    <>
      <PlanRoadmap
        hasExamDate={hasExamDate}
        hasHours={hasHours}
        hasContent={hasContent}
        hasPlan={hasPlan}
      />
      <p class="study-plan-more">
        <button
          class="btn tertiary"
          type="button"
          data-advanced="Simulador de Cenários — E se?"
          data-advanced-key="e-se"
          data-delegated-click="openWhatIfSimulator()"
        >
          Simular &quot;E se?&quot;
        </button>
      </p>
    </>
  );
}

export interface BlockedTopicItem {
  id: string;
  label: string;
  prerequisitesText: string;
}

function BlockedTopicsNote({
  items,
  totalCount,
}: {
  items: BlockedTopicItem[];
  totalCount: number;
}) {
  if (!totalCount) return null;
  const summary = `${totalCount} tópico${totalCount === 1 ? ' aguarda' : 's aguardam'} pré-requisitos`;
  return (
    <Collapsible className="blocked-topics-note" title={summary} keepMounted>
      <p>
        {items.map((item, idx) => (
          <span key={item.id}>
            {idx > 0 ? '; ' : ''}
            {item.label} — requer {item.prerequisitesText}
          </span>
        ))}
        {totalCount > 5 ? ` · e mais ${totalCount - 5}` : ''}.
      </p>
      <small>Conclua a base ou reforce o domínio e recalcule a proposta.</small>
    </Collapsible>
  );
}

export function StudyPlanInsufficientView({
  blockedItems,
  totalBlockedCount,
}: {
  blockedItems: BlockedTopicItem[];
  totalBlockedCount: number;
}) {
  return (
    <>
      <PreviewHeading title="Plano semanal indisponível" />
      <div class="upcoming-empty">
        Não foi possível montar o plano. Confira a data da prova, disponibilidade e carga restante
        dos tópicos elegíveis.
      </div>
      <BlockedTopicsNote items={blockedItems} totalCount={totalBlockedCount} />
      <button class="btn ghost small" type="button" data-delegated-click="clearStudyPlanPreview()">
        Fechar
      </button>
    </>
  );
}

export interface StudyPlanPreviewModel {
  weeklyAvailableMinutes: number;
  weeklyNeedMinutes: number;
  weeklyBalanceMinutes: number;
  weeklyPlannedMinutes: number;
  paceState: string;
  confidence: number;
  evidence?: { evidenceLabel?: string };
  missingEffort?: unknown[];
  maintenanceMinutes?: number;
  subjects?: Array<{ subjectId: string; subjectName: string; minutes: number }>;
  items?: Array<{
    subjectId: string;
    subjectName: string;
    topicId: string;
    topicName: string;
    reasonSummary?: string;
    minutes: number;
    score: number;
    covered?: boolean;
    examImpact?: number;
    examIntelligence?: {
      usedHistory?: boolean;
      presentExamCount: number;
      analyzedExamCount: number;
      confidenceLabel: string;
    };
    activityMix: {
      theory: number;
      questions: number;
      reviews: number;
    };
  }>;
}

export function StudyPlanPreviewView({
  plan,
  blockedItems,
  totalBlockedCount,
  omittedSubjectsCount,
  allocationBarHtml,
  phaseAndAdviceHtml,
  formatPlanMinutes,
}: {
  plan: StudyPlanPreviewModel;
  blockedItems: BlockedTopicItem[];
  totalBlockedCount: number;
  omittedSubjectsCount: number;
  allocationBarHtml: string;
  phaseAndAdviceHtml: string;
  formatPlanMinutes: (minutes: number) => string;
}) {
  const paceLabel =
    plan.paceState === 'deficit'
      ? 'ritmo insuficiente'
      : plan.paceState === 'surplus'
        ? 'capacidade disponível'
        : 'ritmo equilibrado';

  return (
    <>
      {phaseAndAdviceHtml && <HtmlFragment html={phaseAndAdviceHtml} />}
      <PreviewHeading title="Prévia do plano semanal" />
      <div class="study-plan-summary">
        <div>
          <strong>{formatPlanMinutes(plan.weeklyAvailableMinutes)}</strong>
          <span>Capacidade semanal</span>
        </div>
        <div>
          <strong>{formatPlanMinutes(plan.weeklyNeedMinutes)}</strong>
          <span>Necessidade semanal</span>
        </div>
        <div>
          <strong>
            {plan.weeklyBalanceMinutes < 0 ? '-' : '+'}
            {formatPlanMinutes(Math.abs(plan.weeklyBalanceMinutes))}
          </strong>
          <span>Saldo · {paceLabel}</span>
        </div>
        <div>
          <strong>{formatPlanMinutes(plan.weeklyPlannedMinutes)}</strong>
          <span>Proposta semanal</span>
        </div>
      </div>
      {plan.paceState === 'deficit' && (
        <p class="context-note context-note--attention">
          A necessidade estimada até a prova passa a sua capacidade em{' '}
          {formatPlanMinutes(Math.abs(plan.weeklyBalanceMinutes))} por semana. A proposta distribui
          só o que cabe na disponibilidade atual
          {omittedSubjectsCount > 0
            ? ` (${omittedSubjectsCount} disciplina${omittedSubjectsCount === 1 ? ' ficou' : 's ficaram'} com 0 min nesta rodada)`
            : ''}
          .{' '}
          <a class="btn ghost small" href="#metasCapacity">
            Revisar disponibilidade
          </a>{' '}
          <button
            type="button"
            class="btn ghost small"
            data-delegated-click="openWhatIfSimulator()"
          >
            Simular &quot;E se?&quot;
          </button>
        </p>
      )}
      <div class="study-plan-confidence">
        Dados disponíveis: {Math.round(plan.confidence * 100)}% (preenchimento do edital) · força da
        evidência: {plan.evidence?.evidenceLabel?.toLowerCase() || 'não avaliada'}
        {plan.missingEffort?.length
          ? ` · ${plan.missingEffort.length} tópico${plan.missingEffort.length === 1 ? '' : 's'} sem esforço estimado`
          : ''}
      </div>
      <BlockedTopicsNote items={blockedItems} totalCount={totalBlockedCount} />
      <div class="study-plan-actions">
        <button class="btn" type="button" data-delegated-click="confirmStudyPlan()">
          Confirmar e salvar plano
        </button>
        <button class="btn ghost" type="button" data-delegated-click="clearStudyPlanPreview()">
          Descartar proposta
        </button>
      </div>
      {allocationBarHtml && <HtmlFragment html={allocationBarHtml} />}
      <p class="confidence-note">
        Manutenção prevista: {formatPlanMinutes(plan.maintenanceMinutes || 0)} nesta semana.
        Tópicos cobertos recebem questões e revisões. A prioridade usa os mesmos fatores da
        recomendação de estudo.
      </p>
      <div class="study-plan-subjects">
        {(plan.subjects || []).map(item => (
          <div key={item.subjectId}>
            <strong>{item.subjectName}</strong>
            <span>{formatPlanMinutes(item.minutes)} por semana</span>
          </div>
        ))}
      </div>
      <Collapsible
        className="study-plan-details"
        title="Ver divisão por tópico e atividade"
        keepMounted
      >
        {(plan.items || []).map(item => (
          <div
            key={item.topicId}
            class="study-plan-topic"
            tabIndex={-1}
            data-plan-topic-id={item.topicId}
          >
            <span>
              <strong>{item.subjectName}</strong> — {item.topicName}
              <small>
                {item.reasonSummary || 'Prioridade calculada pelos fatores disponíveis'}
              </small>
              {item.examIntelligence?.usedHistory && (
                <small>
                  Histórico validado: {item.examIntelligence.presentExamCount} de{' '}
                  {item.examIntelligence.analyzedExamCount} provas · base histórica{' '}
                  {item.examIntelligence.confidenceLabel.toLowerCase()}. Impacto estimado{' '}
                  {Math.round(item.examImpact || 0)}/100.
                </small>
              )}
            </span>
            <span>
              {formatPlanMinutes(item.minutes)} · prioridade {item.score}/100
              {item.covered ? ' · manutenção' : ''} · teoria{' '}
              {formatPlanMinutes(item.activityMix.theory)} · questões{' '}
              {formatPlanMinutes(item.activityMix.questions)} · revisões{' '}
              {formatPlanMinutes(item.activityMix.reviews)}
            </span>
            <button
              type="button"
              class="btn ghost small"
              data-analysis-nav="hoje"
              data-subject-id={item.subjectId}
              data-topic-id={item.topicId}
            >
              Por que é prioridade?
            </button>
          </div>
        ))}
      </Collapsible>
    </>
  );
}
