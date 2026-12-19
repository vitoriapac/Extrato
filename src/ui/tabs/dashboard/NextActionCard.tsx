import type { ComponentChildren, JSX } from 'preact';
import type { TopicBookmark } from '../../../core/types.js';
import { BookmarkBadge } from '../../components/BookmarkBadge.js';
import { Button } from '../../primitives/button.js';
import { Collapsible } from '../../primitives/collapsible.js';
import { Icon } from '../../primitives/icon.js';

// Same names as the wizard steps (build-onboarding-view-model.ts), in the same order.
const WELCOME_STEPS: ReadonlyArray<readonly [string, string]> = [
  ['Concurso e prova', 'banca, data e meta'],
  ['Disponibilidade', 'quanto cabe em cada dia da semana'],
  ['Edital ou matérias', 'do catálogo, de um arquivo ou à mão'],
  ['Prévia e Hoje', 'o primeiro plano, antes de salvar'],
];

// The daily loop a beginner needs before the wizard: what they do, what the app does back.
const WELCOME_LOOP: ReadonlyArray<readonly [string, string, string]> = [
  ['calendar-event', 'Você abre o Hoje', 'o plano do dia já vem pronto'],
  ['timer', 'Você estuda', 'no cronômetro, com o tempo sugerido'],
  ['list-check', 'Você registra questões', 'o app agenda revisões e ajusta as prioridades'],
];

const PRIORITY_HINT =
  'Mistura o peso do tópico na prova, seu acerto e o tempo sem revisar. Quanto maior, mais vale estudar agora.';

/** "prioridade alta (72 de 100)": a palavra diz o que fazer, o número fica de apoio. */
export function priorityText(score: number): string {
  const value = Math.round(score);
  const level = value >= 70 ? 'alta' : value >= 40 ? 'média' : 'baixa';
  return `prioridade ${level} (${value} de 100)`;
}

export interface NextActionSixQuestions {
  what: {
    subjectName: string;
    topicName: string;
  };
  why: {
    primaryReason: string;
    additionalReasons?: string[];
  };
  duration: {
    minutesFormatted: string;
    minutesNumeric?: number;
  };
  importance: {
    priorityScore?: number | null;
    impactLabel?: string;
    weightLabel?: string;
  };
  evidence: {
    masteryLabel?: string;
    evidenceStrengthLabel?: string;
    accuracyLabel?: string;
    historicalPresenceLabel?: string;
  };
  nextStep: {
    activityType: 'study' | 'review' | 'questions' | 'simulation' | string;
    actionLabel: string;
    buttonText: string;
    buttonAction:
      | { type: 'daily-start'; planItemId: string }
      | { type: 'daily-resume' }
      | { type: 'recommendation'; actionId: string; source: string }
      | { type: 'timer-focus' }
      | { type: 'blocked'; reason: string }
      | { type: string; [key: string]: any };
  };
  bookmark?: TopicBookmark | null | any;
  resumeLabel?: string;
  practiceLinks?: {
    tecUrl: string;
    qcUrl: string;
    customUrl?: string | null;
    isCustom?: boolean;
  } | null;
}

export interface NextActionCardProps {
  model: NextActionSixQuestions | null;
  practiceLinks?: {
    tecUrl: string;
    qcUrl: string;
    customUrl?: string | null;
    isCustom?: boolean;
  } | null;
  emptyState?: {
    message?: string;
    timerHref?: string | null;
    isFirstRun?: boolean;
    onboardingTitle?: string;
    onboardingDescription?: string;
    onOpenOnboarding?: () => void;
    onOpenDemo?: () => void;
  } | null;
  isInProgress?: boolean;
  activeTimerNotice?: ComponentChildren;
  suggestionNotice?: ComponentChildren;
  explanationNode?: ComponentChildren;
  activeTimerNoticeHtml?: string;
  suggestionNoticeHtml?: string;
  explanationHtml?: string;
  dataAttributes?: Record<string, string>;
  onExecuteAction?: () => void;
  onOpenTopicIntelligence?: () => void;
}

export function NextActionCard({
  model,
  emptyState,
  practiceLinks,
  isInProgress = false,
  activeTimerNotice,
  suggestionNotice,
  explanationNode,
  activeTimerNoticeHtml = '',
  suggestionNoticeHtml = '',
  explanationHtml = '',
  dataAttributes = {},
  onExecuteAction,
  onOpenTopicIntelligence,
}: NextActionCardProps): JSX.Element {
  if (!model) {
    if (emptyState?.isFirstRun) {
      return (
        <div className="overview-next-action-container">
          {activeTimerNotice ??
            (activeTimerNoticeHtml ? (
              <div dangerouslySetInnerHTML={{ __html: activeTimerNoticeHtml }} />
            ) : null)}
          <section
            className="welcome-hero-card flex flex-col gap-3"
            aria-labelledby="welcomeHeroTitle"
            data-welcome-hero="true"
          >
            <div className="flex flex-col gap-1">
              <h3 id="welcomeHeroTitle" className="welcome-hero-card__title m-0">
                {emptyState.onboardingTitle || 'Boas-vindas ao Extrato de Estudos'}
              </h3>
              <p className="text-sm text-secondary m-0 leading-relaxed">
                {emptyState.onboardingDescription ||
                  'Em cerca de 2 minutos você sai com o plano de hoje pronto. Depois, o app reorganiza o plano conforme você estuda.'}
              </p>
            </div>
            <ol className="welcome-hero-card__loop" aria-label="Como funciona no dia a dia">
              {WELCOME_LOOP.map(([icon, action, result]) => (
                <li key={action}>
                  <Icon name={icon} size={16} class="shrink-0" />
                  <span>{action}</span>
                  <small>{result}</small>
                </li>
              ))}
            </ol>
            <p className="welcome-hero-card__kicker m-0">Para montar o plano, 4 perguntas:</p>
            {/* The wizard's own four steps, as statement lines: the first plan is the sum of them. */}
            <ol className="welcome-hero-card__steps" aria-label="Etapas da configuração">
              {WELCOME_STEPS.map(([step, detail]) => (
                <li key={step}>
                  <span>{step}</span>
                  <small>{detail}</small>
                </li>
              ))}
            </ol>
            <p className="welcome-hero-card__faq m-0">
              Sem edital em mãos? Escolha matérias do catálogo ou digite à mão. Sem data de prova?
              Use um prazo estimado e troque depois.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                className="btn inline-flex items-center gap-2"
                data-guided-action="open"
                onClick={emptyState.onOpenOnboarding}
                aria-label="Montar meu plano de estudos agora"
              >
                <Icon name="compass" size={16} class="shrink-0" />
                <span>Montar meu plano de estudos</span>
              </button>
              <button
                type="button"
                className="btn ghost inline-flex items-center gap-2"
                id="enterDemoHeroBtn"
                onClick={() => {
                  if (emptyState.onOpenDemo) {
                    emptyState.onOpenDemo();
                  } else {
                    const enterBtn =
                      document.getElementById('enterDemoBtn') ||
                      document.getElementById('enterDemoEmptyBtn');
                    enterBtn?.click();
                  }
                }}
                aria-label="Explorar demonstração interativa com dados fictícios"
              >
                <Icon name="player-play" size={14} class="shrink-0" />
                <span>Explorar demonstração</span>
              </button>
              <button
                type="button"
                className="btn ghost inline-flex items-center gap-2"
                data-help-topic-link="how-it-works"
              >
                <Icon name="help-circle" size={14} class="shrink-0" />
                <span>Como funciona</span>
              </button>
            </div>
            <p className="welcome-hero-card__privacy m-0">
              Seus dados ficam neste navegador e funcionam sem internet.
            </p>
          </section>
        </div>
      );
    }

    return (
      <div className="overview-next-action-container">
        {activeTimerNotice ??
          (activeTimerNoticeHtml ? (
            <div dangerouslySetInnerHTML={{ __html: activeTimerNoticeHtml }} />
          ) : null)}
        <p className="overview-alert-empty">
          {emptyState?.message || 'Ainda não há um tópico recomendado com os dados atuais.'}
        </p>
        {Boolean(emptyState?.timerHref) && (
          <a className="btn ghost small" href={emptyState!.timerHref!}>
            Ver cronômetro e registrar estudo
          </a>
        )}
      </div>
    );
  }

  const { what, why, duration, importance, evidence, nextStep, bookmark, resumeLabel } = model;

  const renderActionButton = () => {
    const { buttonAction, buttonText } = nextStep;

    if (buttonAction.type === 'blocked') {
      return (
        <button className="btn" type="button" disabled title={buttonAction.reason}>
          {buttonText || 'Finalize a sessão atual'}
        </button>
      );
    }

    if (buttonAction.type === 'timer-focus') {
      return (
        <button
          className="btn"
          type="button"
          data-delegated-click="openStudyTimerFocus()"
          onClick={onExecuteAction}
          title="Retomar sessão (Alt+Enter)"
          aria-keyshortcuts="Alt+Enter"
        >
          {buttonText || 'Retomar sessão'}
        </button>
      );
    }

    if (buttonAction.type === 'daily-resume') {
      return (
        <button
          className="btn"
          type="button"
          data-daily-resume
          onClick={onExecuteAction}
          title="Retomar sessão (Alt+Enter)"
          aria-keyshortcuts="Alt+Enter"
        >
          {buttonText || 'Retomar sessão'}
        </button>
      );
    }

    if (buttonAction.type === 'daily-start') {
      return (
        <button
          className="btn"
          type="button"
          data-daily-start={buttonAction.planItemId}
          onClick={onExecuteAction}
          title="Iniciar estudo (Alt+Enter)"
          aria-keyshortcuts="Alt+Enter"
        >
          {buttonText || 'Iniciar estudo'}
        </button>
      );
    }

    if (buttonAction.type === 'recommendation') {
      return (
        <button
          className="btn"
          type="button"
          data-delegated-click={`executeStudyRecommendation('${buttonAction.actionId}','${buttonAction.source}')`}
          onClick={onExecuteAction}
          title="Iniciar recomendação (Alt+Enter)"
          aria-keyshortcuts="Alt+Enter"
        >
          {buttonText || 'Iniciar'}
        </button>
      );
    }

    return (
      <button className="btn" type="button" onClick={onExecuteAction}>
        {buttonText || 'Iniciar'}
      </button>
    );
  };

  return (
    <div className="overview-next-action-wrapper">
      {activeTimerNoticeHtml && <div dangerouslySetInnerHTML={{ __html: activeTimerNoticeHtml }} />}

      <article
        className={`card card--action overview-action-card ${isInProgress ? 'is-in-progress' : ''}`}
        {...dataAttributes}
      >
        <div>
          {/* 1. O que devo estudar? */}
          <h3>
            {what.subjectName} · {what.topicName}
          </h3>
          {why.primaryReason && <p className="overview-action-reason">{why.primaryReason}</p>}

          {/* Metadados: 3. Quanto tempo? + 4. Importância + Tipo */}
          <p className="daily-execution-metadata">
            <strong>{duration.minutesFormatted}</strong> · {nextStep.actionLabel}
            {importance.priorityScore != null && (
              <span className="next-action-priority">
                {' '}
                · <span title={PRIORITY_HINT}>{priorityText(importance.priorityScore)}</span>
              </span>
            )}
            {importance.impactLabel && <> · {importance.impactLabel}</>}
          </p>

          {/* Ponto de parada (Bookmark) */}
          {Boolean(bookmark || resumeLabel) && (
            <p className="overview-action-resume flex items-center gap-2">
              <span>Continuar de: {resumeLabel || ''}</span>
              {bookmark && !resumeLabel && <BookmarkBadge bookmark={bookmark} />}
            </p>
          )}

          {/* 5. Que evidência indica a necessidade? */}
          {(evidence.masteryLabel ||
            evidence.accuracyLabel ||
            evidence.historicalPresenceLabel) && (
            <p className="overview-action-reason text-xs text-secondary mt-1">
              {[evidence.masteryLabel, evidence.accuracyLabel, evidence.historicalPresenceLabel]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}

          {isInProgress && <span className="active-study-status">Em andamento · Sessão ativa</span>}
          {nextStep.buttonAction.type === 'blocked' && <p>{nextStep.buttonAction.reason}</p>}
        </div>

        {/* 6. O que devo fazer a seguir? (Ação principal + atalho da Ficha; links externos em linha discreta) */}
        <div className="overview-action-buttons flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {renderActionButton()}
            {onOpenTopicIntelligence && (
              <Button
                type="button"
                variant="ghost"
                size="small"
                onClick={onOpenTopicIntelligence}
                className="inline-flex items-center gap-1"
                aria-label={`Abrir Ficha Inteligente de ${what.topicName}`}
              >
                <Icon name="file-text" size={13} class="shrink-0 text-secondary" />
                <span>Detalhar ficha</span>
              </Button>
            )}
          </div>
          {(practiceLinks || model.practiceLinks) && (
            <Collapsible
              className="practice-links-fold text-xs text-muted pt-0.5"
              density="compact"
              keepMounted
              icon="external-link"
              title="Praticar fora (TEC / QConcursos)"
            >
              <div
                className="practice-action-links flex flex-wrap items-center gap-3 pt-1"
                role="group"
                aria-label="Atalhos para resolução de questões"
              >
                <a
                  href={(practiceLinks || model.practiceLinks)!.tecUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-secondary hover:text-primary no-underline font-medium"
                  title={`Resolver questões de ${what.topicName} no TEC Concursos`}
                  aria-label={`Resolver questões de ${what.topicName} no TEC Concursos (abre em nova aba)`}
                >
                  <Icon name="external-link" size={12} class="shrink-0" />
                  <span>Questões no TEC</span>
                </a>
                <a
                  href={(practiceLinks || model.practiceLinks)!.qcUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-secondary hover:text-primary no-underline font-medium"
                  title={`Resolver questões de ${what.topicName} no QConcursos`}
                  aria-label={`Resolver questões de ${what.topicName} no QConcursos (abre em nova aba)`}
                >
                  <Icon name="external-link" size={12} class="shrink-0" />
                  <span>QConcursos</span>
                </a>
                {(practiceLinks || model.practiceLinks)!.customUrl && (
                  <a
                    href={(practiceLinks || model.practiceLinks)!.customUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-accent font-medium hover:underline no-underline"
                    title="Abrir caderno personalizado do tópico"
                    aria-label={`Abrir caderno personalizado de ${what.topicName} (abre em nova aba)`}
                  >
                    <Icon name="bookmark" size={12} class="shrink-0 text-accent" />
                    <span>Caderno</span>
                  </a>
                )}
              </div>
            </Collapsible>
          )}
        </div>

        {/* Sugestão contextual (fora do plano ou alternativa) */}
        {suggestionNotice ??
          (suggestionNoticeHtml ? (
            <div dangerouslySetInnerHTML={{ __html: suggestionNoticeHtml }} />
          ) : null)}

        {/* 2. Motivos adicionais: só quando não há a explicação detalhada, que já os traz (um disclose por decisão). */}
        {Boolean(why.additionalReasons?.length) && !explanationNode && !explanationHtml && (
          <Collapsible
            className="daily-execution-reasons mt-2"
            density="compact"
            keepMounted
            title="Por que estudar isso agora?"
          >
            <ul>
              {(why.additionalReasons || []).map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </Collapsible>
        )}

        {/* Explicação detalhada da recomendação (Provas, Você, Metodologia) */}
        {explanationNode ??
          (explanationHtml ? <div dangerouslySetInnerHTML={{ __html: explanationHtml }} /> : null)}
      </article>
    </div>
  );
}
