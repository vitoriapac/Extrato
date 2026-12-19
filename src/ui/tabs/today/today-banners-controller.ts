import { trackOnboardingStep } from '../../../application/telemetry/onboarding-funnel.js';
import { createClock } from '../../../core/clock.js';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { mountPreact, unmountPreact } from '../../preact-mount.js';
import { syncDataBodyClasses } from '../../shell/sync-data-body-classes.js';
import { FirstStepsMission } from '../../components/FirstStepsMission.js';
import {
  buildFirstStepsMission,
  hasStudyPlan,
  type FirstStepsMissionModel,
} from '../../../application/onboarding/build-first-steps-mission.js';
import { buildFinalStretchBanner } from '../../../domain/planning/final-stretch-policy.js';
import { FinalStretchBanner } from '../../components/FinalStretchBanner.js';
import { ExamProtocolCard } from '../../components/ExamProtocolCard.js';
import {
  buildExamProtocol,
  toggleExamProtocolCheck,
} from '../../../domain/planning/exam-protocol.js';
import { examMinutesPerQuestion } from '../../../domain/exams/simulation-score.js';
import { SleepCheckin } from '../../components/SleepCheckin.js';
import { PostExamCard } from '../../components/PostExamCard.js';
import {
  appealTaskDate,
  buildPostExamModel,
  normalizePostExam,
} from '../../../domain/planning/post-exam.js';
import { archivePostExamCycle } from '../../../application/exams/archive-post-exam-cycle.js';
import { recordSleep } from '../../../domain/sleep-log.js';
import { RealWeekBanner, type RealWeekBannerProps } from '../../components/RealWeekBanner.js';
import type { TodayTabControllerContext } from './today-tab-controller.js';

/** Faixas de topo da aba Hoje: primeiros passos, reta final e semana real. */
export function createTodayBannersController(ctx: TodayTabControllerContext) {
  const {
    document: doc = typeof document !== 'undefined' ? document : (null as any),
    getState = () => ({}),
    isDemoMode = () => false,
    todayISO = createClock().today,
    activateTab: _activateTab = () => {},
    whatIfController,
    getRevisoesUnificadas = () => [],
    diasParaRevisao = () => null,
    startOfWeek = (iso: string) => iso,
  } = ctx;

  let demoFirstStepsDismissed = false;
  // Progresso visto na última renderização: só comemora o que mudou nesta visita, não ao recarregar.
  let lastMissionProgress: number | null = null;

  function renderFirstStepsMissionHtml(model: FirstStepsMissionModel): string {
    if (!model.visible && !model.canRestore) return '';
    return render(
      h(FirstStepsMission, {
        model,
        onDismiss: ctx.onDismissFirstSteps,
        onRestore: ctx.onRestoreFirstSteps,
        onStartTour: ctx.onStartTour,
        onExecuteMission: ctx.onExecuteFirstStepsMission,
      })
    );
  }

  function mountFirstStepsMission(container: Element, model: FirstStepsMissionModel): void {
    if (!model.visible && !model.canRestore) {
      mountPreact(null, container);
      return;
    }
    mountPreact(
      h(FirstStepsMission, {
        model,
        onDismiss: ctx.onDismissFirstSteps,
        onRestore: ctx.onRestoreFirstSteps,
        onStartTour: ctx.onStartTour,
        onExecuteMission: ctx.onExecuteFirstStepsMission,
      }),
      container
    );
  }

  function isFirstStepsDismissed(): boolean {
    if (isDemoMode()) {
      return demoFirstStepsDismissed;
    }
    try {
      return (
        typeof localStorage !== 'undefined' &&
        Boolean(
          localStorage.getItem('extrato_first_steps_dismissed') ??
          localStorage.getItem('studytrack_first_steps_dismissed')
        )
      );
    } catch {
      return false;
    }
  }

  function dismissFirstSteps(): void {
    if (isDemoMode()) {
      demoFirstStepsDismissed = true;
    } else {
      try {
        if (typeof localStorage !== 'undefined')
          localStorage.setItem('extrato_first_steps_dismissed', '1');
      } catch {}
    }
  }

  function restoreFirstSteps(): void {
    if (isDemoMode()) {
      demoFirstStepsDismissed = false;
    } else {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('extrato_first_steps_dismissed');
          localStorage.removeItem('studytrack_first_steps_dismissed');
        }
      } catch {}
    }
  }

  function renderFirstStepsMissionCard() {
    if (!doc) return;
    let slot = doc.getElementById('firstStepsMissionSlot');
    if (!slot) {
      const summary = doc.getElementById('todayExecutionSummary');
      if (summary) {
        slot = doc.createElement('div');
        slot.id = 'firstStepsMissionSlot';
        summary.parentNode?.insertBefore(slot, summary);
      }
    }
    if (!slot) return;

    const state = getState();
    const dismissed = isFirstStepsDismissed();

    const hasPlan = hasStudyPlan(state);
    // Criar o plano re-renderiza o Hoje: a marca de primeiro acesso sai aqui também.
    syncDataBodyClasses(doc.body, state);
    const sessionsCount = Array.isArray(state.studySessions) ? state.studySessions.length : 0;
    const questionsCount = Array.isArray(state.questoes) ? state.questoes.length : 0;

    const missionModel = buildFirstStepsMission({
      hasPlan,
      sessionsCount,
      questionsCount,
      reviewsDoneCount: (state.reviewAgenda || []).filter(
        (review: { status?: string } | null) => review?.status === 'Concluído'
      ).length,
      weeklyClosesCount: (state.weeklyCloseSnapshots || []).length,
      nextReviewDate:
        (state.reviewAgenda || [])
          .filter(
            (review: { status?: string; date?: string } | null) =>
              review?.status !== 'Concluído' && typeof review?.date === 'string'
          )
          .map((review: { date?: string }) => review.date as string)
          .sort()[0] || null,
      dismissed,
    });

    const progress = (missionModel.stage - 1) * 10 + missionModel.completedCount;
    if (lastMissionProgress !== null && progress > lastMissionProgress && !isDemoMode()) {
      trackOnboardingStep('mission_progress', {
        stage: missionModel.stage,
        completed: missionModel.completedCount,
      });
      // Marco isolado já aparece no cartão e no resultado da sessão; um aviso a mais cobria o das conquistas.
      if (missionModel.stage === 2 && missionModel.completedCount === 0)
        ctx.showToast?.('Primeiros passos concluídos! Veja os próximos marcos em Hoje.');
    }
    lastMissionProgress = progress;

    // Até a 1ª sessão a missão fica no topo do Hoje (no celular, sem rolar); depois, o plano volta a ser o 1º bloco.
    slot.setAttribute(
      'data-first-session-pending',
      String(
        missionModel.visible && ['plan', 'session'].includes(missionModel.activeMission?.id ?? '')
      )
    );
    mountFirstStepsMission(slot, missionModel);
  }

  function renderPostExam(slot: HTMLElement): boolean {
    const state = getState();
    const blueprint = state.examBlueprint || {};
    const examDate: string | null = state.examDate || null;
    const lastProjection = (state.projectionSnapshots || [])
      .filter(
        (s: Record<string, unknown>) =>
          s &&
          s.kind !== 'achievement' &&
          typeof s.low === 'number' &&
          typeof s.high === 'number' &&
          (!examDate || !s.date || String(s.date) <= examDate)
      )
      .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
        String(b.date || '').localeCompare(String(a.date || ''))
      )[0];
    const projectedRange = lastProjection
      ? {
          date: lastProjection.date,
          low: lastProjection.low,
          central: lastProjection.central,
          high: lastProjection.high,
        }
      : null;
    const latestReadiness = (state.readinessSnapshots || [])
      .slice()
      .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
        String(b.date || '').localeCompare(String(a.date || ''))
      )[0];
    const model = buildPostExamModel({
      examDate,
      today: todayISO(),
      record: blueprint.postExam || null,
      scoring: blueprint.scoringMode || null,
      cutoff: blueprint.cutoff,
      targetScore: blueprint.targetScore ?? null,
      projectedRange,
      blueprintSubjects: blueprint.subjects || [],
      blocks: blueprint.blocks || [],
    });
    if (!model) return false;
    const appealTitle = `Prazo de recurso da prova de ${model.examDate.split('-').reverse().join('/')}`;
    const save = (change: Record<string, unknown>) => {
      const latest = getState();
      if (!latest.examBlueprint) return;
      latest.examBlueprint.postExam = normalizePostExam({ ...model.record, ...change });
      ctx.persistAndRender?.();
      renderExamProtocol();
    };
    mountPreact(
      h(PostExamCard, {
        model,
        appealScheduled: (state.calendar || []).some(
          (item: { kind?: string; title?: string }) =>
            item?.kind === 'task' && item.title === appealTitle
        ),
        defaultHistoricalMeta: {
          board: blueprint.banca || '',
        },
        blueprintSubjects: blueprint.subjects || [],
        subjectNames: Object.fromEntries(
          (state.subjects || []).map((s: { id: string; name: string }) => [s.id, s.name])
        ),
        breakdownRows: (blueprint.subjects || [])
          .filter((item: { subjectId?: string | null }) => item.subjectId)
          .map((item: { subjectId: string; expectedQuestions?: number }) => ({
            subjectId: item.subjectId,
            name:
              (state.subjects || []).find((s: { id: string }) => s.id === item.subjectId)?.name ||
              item.subjectId,
            expectedQuestions: item.expectedQuestions || 0,
          })),
        onSaveBreakdown: breakdown => save({ breakdown }),
        onSaveAppeals: appeals => save({ appeals }),
        onSaveAnswers: answers => save(answers),
        onSaveAppeal: deadline => save({ appealDeadline: deadline || null }),
        onScheduleAppeal: () => {
          const latest = getState();
          const deadline = model.record.appealDeadline;
          if (!deadline) return;
          (latest.calendar ||= []).push({
            id: ctx.uid ? ctx.uid('cal') : `cal-${Date.now()}`,
            kind: 'task',
            title: appealTitle,
            date: appealTaskDate(deadline, todayISO()),
            status: 'Não iniciado',
            estimatedMinutes: 60,
            subjectId: null,
            description: `Prazo final: ${deadline.split('-').reverse().join('/')}. Confira o gabarito preliminar e o edital antes de recorrer.`,
            recurrence: 'none',
            reviewType: '—',
          });
          ctx.persistAndRender?.();
          renderExamProtocol();
        },
        onArchiveCycle: async payload => {
          const latest = getState();
          const result = await archivePostExamCycle({
            state: latest,
            today: todayISO(),
            transitionMode: payload.transitionMode,
            nextExamDate: payload.nextExamDate,
            projectedRange,
            readinessAtClose:
              typeof latestReadiness?.score === 'number' ? latestReadiness.score : null,
            registerHistoricalExam: payload.registerHistoricalExam,
            historicalExamMetadata: payload.historicalExamMetadata,
            createSafetyBackup: ctx.createSafetyBackup,
            uid: ctx.uid,
          });
          if (result.ok) {
            ctx.showToast?.(
              result.historicalExamId
                ? 'Ciclo arquivado e prova registrada na Inteligência de Provas.'
                : 'Ciclo arquivado. Histórico preservado.'
            );
            ctx.persistAndRender?.();
            renderExamProtocol();
          }
          return result;
        },
      }),
      slot
    );
    return true;
  }

  function renderExamProtocol() {
    const slot = doc?.getElementById('examProtocolSlot');
    if (!slot) return;
    const state = getState();
    const blueprint = state.examBlueprint || {};
    const examDate = state.examDate || null;
    const protocol = buildExamProtocol({
      daysToExam: examDate ? diasParaRevisao(examDate) : null,
      examDate,
      checks: blueprint.protocolChecks,
      examMinutesPerQuestion: examMinutesPerQuestion(blueprint),
      netScoring: blueprint.scoringMode === 'certo-errado',
    });
    if (!protocol) {
      // Depois da data da prova, o mesmo lugar mostra o gabarito, o recurso e o próximo concurso.
      if (renderPostExam(slot)) return;
      unmountPreact(slot);
      slot.replaceChildren();
      return;
    }
    mountPreact(
      h(ExamProtocolCard, {
        protocol,
        onToggle: (key: string) => {
          const current = getState();
          if (!current.examBlueprint || !examDate) return;
          current.examBlueprint.protocolChecks = toggleExamProtocolCheck(
            current.examBlueprint.protocolChecks,
            examDate,
            key
          );
          ctx.persistAndRender?.();
        },
      }),
      slot
    );
  }

  function renderSleepCheckin() {
    const mount = doc?.getElementById('sleepCheckinMount');
    if (!mount) return;
    const state = getState();
    const today = todayISO();
    const current = (state.sleepLog || []).find((entry: { date: string }) => entry.date === today);
    mountPreact(
      h(SleepCheckin, {
        quality: current?.quality || null,
        onChoose: quality => {
          const latest = getState();
          latest.sleepLog = recordSleep(latest.sleepLog || [], todayISO(), quality);
          ctx.persistAndRender?.();
          // O render geral pode pular a aba Hoje; o toque precisa refletir na hora.
          renderSleepCheckin();
        },
      }),
      mount
    );
  }

  function renderFinalStretchBanner() {
    // Os avisos diários da semana (protocolo da prova e sono) seguem o mesmo ciclo de render.
    renderExamProtocol();
    renderSleepCheckin();
    if (!doc) return;
    const slot = doc.getElementById('finalStretchBannerSlot');
    if (!slot) return;
    const state = getState();
    const days = state.examDate ? diasParaRevisao(state.examDate) : null;
    const bannerModel = buildFinalStretchBanner(
      days,
      state.examBlueprint?.activeExamTags?.[0] || 'sua prova'
    );
    if (!bannerModel.active) {
      unmountPreact(slot);
      slot.replaceChildren();
      return;
    }
    mountPreact(
      h(FinalStretchBanner, {
        banner: bannerModel,
        onOpenWhatIf: () => whatIfController?.open(),
      }),
      slot
    );
  }

  function renderRealWeekBannerHtml(props: RealWeekBannerProps): string {
    return render(h(RealWeekBanner, props));
  }

  function mountRealWeekBanner(container: Element, props: RealWeekBannerProps): void {
    mountPreact(h(RealWeekBanner, props), container);
  }

  let demoRealWeekBannerDismissed = false;

  function isRealWeekBannerDismissed(): boolean {
    if (isDemoMode()) return demoRealWeekBannerDismissed;
    try {
      return (
        typeof sessionStorage !== 'undefined' &&
        Boolean(sessionStorage.getItem('extrato_real_week_banner_dismissed'))
      );
    } catch {
      return false;
    }
  }

  function dismissRealWeekBanner(): void {
    if (isDemoMode()) {
      demoRealWeekBannerDismissed = true;
    } else {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('extrato_real_week_banner_dismissed', '1');
        }
      } catch {}
    }
    renderRealWeekBanner();
  }

  function restoreRealWeekBanner(): void {
    if (isDemoMode()) {
      demoRealWeekBannerDismissed = false;
    } else {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('extrato_real_week_banner_dismissed');
        }
      } catch {}
    }
    renderRealWeekBanner();
  }

  function renderRealWeekBanner(): void {
    if (!doc) return;
    let slot = doc.getElementById('todayRealWeekBannerSlot');
    if (!slot) {
      const summary = doc.getElementById('todayExecutionSummary');
      if (summary) {
        slot = doc.createElement('div');
        slot.id = 'todayRealWeekBannerSlot';
        summary.parentNode?.insertBefore(slot, summary);
      }
    }
    if (!slot) return;

    if (isRealWeekBannerDismissed()) {
      unmountPreact(slot);
      slot.replaceChildren();
      return;
    }

    const state = getState();
    const today = todayISO();
    const overdueCount = getRevisoesUnificadas().filter(
      (r: any) => r.date && r.date < today && r.status !== 'Concluído'
    ).length;

    const startWeek = startOfWeek(today);
    const pastPlans = (state.dailyPlans || []).filter(
      (p: any) => p.date >= startWeek && p.date < today
    );
    const plannedPastMinutes = pastPlans.reduce(
      (sum: number, p: any) =>
        sum +
        (p.items || [])
          .filter(
            (it: any) => !['skipped', 'replaced', 'deferred', 'discarded'].includes(it.status)
          )
          .reduce((t: number, it: any) => t + (Number(it.plannedMinutes) || 0), 0),
      0
    );
    const executedPastMinutes = (state.studySessions || [])
      .filter((s: any) => s.date >= startWeek && s.date < today)
      .reduce((sum: number, s: any) => sum + (Number(s.durationSeconds) || 0) / 60, 0);

    const deficitMinutes = Math.max(0, Math.round(plannedPastMinutes - executedPastMinutes));

    if (overdueCount === 0 && deficitMinutes === 0) {
      unmountPreact(slot);
      slot.replaceChildren();
      return;
    }

    const bannerProps: RealWeekBannerProps = {
      overdueCount,
      deficitMinutes,
      onOpenRecoveryMission: () => {
        if (ctx.onOpenRecoveryMission) {
          ctx.onOpenRecoveryMission();
        } else {
          const btn = doc.querySelector?.(
            '[data-action="open-recovery-mission"]'
          ) as HTMLElement | null;
          btn?.click();
        }
      },
      onRecalibrateWeek: () => {
        if (ctx.onRecalibrateWeek) {
          ctx.onRecalibrateWeek();
        } else {
          _activateTab('metas');
          setTimeout(() => {
            doc.getElementById('metasTab-semana')?.click();
            doc
              .getElementById('weeklyReplan')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        }
      },
      onDismiss: dismissRealWeekBanner,
    };

    mountRealWeekBanner(slot, bannerProps);
  }

  return {
    renderFirstStepsMissionHtml,
    mountFirstStepsMission,
    isFirstStepsDismissed,
    dismissFirstSteps,
    restoreFirstSteps,
    renderFirstStepsMissionCard,
    renderFinalStretchBanner,
    renderRealWeekBannerHtml,
    mountRealWeekBanner,
    renderRealWeekBanner,
    isRealWeekBannerDismissed,
    dismissRealWeekBanner,
    restoreRealWeekBanner,
  };
}
