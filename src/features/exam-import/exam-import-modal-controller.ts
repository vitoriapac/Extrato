import { h } from 'preact';
import { mountPreact } from '../../ui/preact-mount.js';
import { ExamImportModal } from '../../ui/modals/ExamImportModal.js';
import { syncDialogOpen } from '../../ui/primitives/dialog.js';
import { selectExamTopics, toggleExamSubject } from './exam-import-actions.js';
import { createExamImportState, resetExamImportState } from './exam-import-state.js';
import { buildExamImportViewModel } from './exam-import-view-model.js';
import {
  renderExamImport as renderExamImportView,
  syncExamSubjectCheckboxes as syncExamSubjectCheckboxesView,
} from './exam-import-renderer.js';
import { createEditalImportFacade } from '../../application/subjects/edital-import-facade.js';
import { createExamImportController } from './exam-import-controller.js';
import {
  catalogSubjectsBeyondLimit,
  remainingSubjectSlots,
} from '../../application/billing/paywall-triggers.js';
import {
  ensureCatalogExamProfiles,
  upsertExamProfile,
} from '../../application/exams/exam-profiles-sync.js';
import type { ExamBlueprintSubject, ExamProfile } from '../../core/types.js';
import { formatLocalDate } from '../../core/date-utils.js';

export interface ExamImportModalControllerContext {
  document: Document;
  state: any;
  uiState?: any;
  examImportService: any;
  EXAM_PRESETS: readonly any[];
  EXAM_SOURCES: Record<string, any>;
  EXAM_TAGS: Record<string, string>;
  ensureExamCatalog: () => Promise<unknown>;
  ensureExamPreset?: (presetId: string) => Promise<unknown>;
  topicExamScopeLabel?: (topic: any) => string;
  isCommonTopic: (topic: any, tags: string[]) => boolean;
  normalizeExamTags: (tags: string[]) => string[];
  setActiveExamTags: (state: any, tags: string[], opts?: any) => void;
  suspendGuidedOnboarding?: () => void;
  resumeGuidedOnboarding?: (step: string) => void;
  activateTab?: (tab: string) => void;
  persistAndRender: () => void;
  showToast: (msg: string) => void;
  pluralize: (count: number, singular: string, plural?: string) => string;
  nowISO?: () => string;
  todayISO?: () => string;
  escapeHtml?: (s: string) => string;
  escapeAttr?: (s: string) => string;
  examBadges?: (topic: Record<string, any>) => string;
}

export function createExamImportModalController(ctx: ExamImportModalControllerContext) {
  const editalImportFacade = createEditalImportFacade({
    catalog: ctx.EXAM_PRESETS,
    importService: ctx.examImportService,
  });

  const mountNode =
    typeof globalThis.document !== 'undefined' &&
    ctx.document === globalThis.document &&
    typeof ctx.document?.createElement === 'function'
      ? ctx.document.getElementById('examImportMount')
      : null;

  const examImportState = createExamImportState(ctx.EXAM_PRESETS[0]);
  const modalViewState = {
    open: false,
    backHidden: true,
    nextLabel: 'Continuar',
    nextDisabled: false,
  };
  let examImportOrigin: string | null = null;
  // Disciplinas que a própria tela desmarcou por limite do plano, para explicar e deixar trocar.
  let limitLeftOut: string[] | null = null;

  function renderModal() {
    if (!mountNode) return;
    mountPreact(
      h(ExamImportModal, {
        open: modalViewState.open,
        backHidden: modalViewState.backHidden,
        nextLabel: modalViewState.nextLabel,
        nextDisabled: modalViewState.nextDisabled,
        onClose: () => closeExamImport(),
      }),
      mountNode
    );
    syncDialogOpen(ctx.document, 'examImportOverlay', modalViewState.open);
  }

  if (mountNode) {
    renderModal();
  }

  const nowISO = ctx.nowISO || (() => new Date().toISOString());
  const escapeHtml =
    ctx.escapeHtml ||
    ((str: string) =>
      String(str || '').replace(
        /[&<>"']/g,
        c =>
          ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
          })[c] || c
      ));
  const escapeAttr =
    ctx.escapeAttr ||
    ((str: string) =>
      String(str || '').replace(
        /[&<>"']/g,
        c =>
          ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
          })[c] || c
      ));

  function selectedExamPreset() {
    return (
      ctx.EXAM_PRESETS.find(item => item.id === examImportState.presetId) || ctx.EXAM_PRESETS[0]
    );
  }

  /** Pesos oficiais do edital para as disciplinas que ainda não têm configuração. */
  function presetSubjectConfigs(
    preset: Record<string, any>,
    existing: Array<{ subjectId: string | null }>
  ) {
    const source = (preset.sources || []).length === 1 ? preset.sources[0] : null;
    if (!source || !(ctx.EXAM_SOURCES as Record<string, any>)[source]?.official) return null;
    const configured = new Set(existing.map(item => item.subjectId));
    const configs: ExamBlueprintSubject[] = [];
    for (const subject of ctx.state.subjects || []) {
      if (configured.has(subject.id)) continue;
      const metric = subject.examMetrics?.[source];
      if (!metric || metric.mappingType !== 'direct' || metric.expectedQuestions == null) continue;
      configs.push({
        subjectId: subject.id,
        expectedQuestions: metric.expectedQuestions,
        questionWeight: metric.questionWeight!,
        priority: 'normal',
        masteryTarget: null,
        sourceRef: source,
        official: Boolean(metric.official),
        mappingType: metric.mappingType,
      });
    }
    return configs;
  }

  function applyPresetBlueprintDefaults(preset: Record<string, any>) {
    const state = ctx.state;
    const today = ctx.todayISO?.() ?? formatLocalDate(new Date()) ?? '';
    const tags: string[] = ctx.normalizeExamTags(preset.examTags || []);
    const profiles: ExamProfile[] = state.examProfiles || [];
    // Edital de outra prova: os pesos vão para o perfil dela, sem tocar a prova em foco.
    if (profiles.length && tags.length && !tags.includes(state.examFocusId)) {
      ensureCatalogExamProfiles(state, tags, today);
      for (const tag of tags) {
        const profile = state.examProfiles.find((p: ExamProfile) => p.id === tag);
        const configs = presetSubjectConfigs(preset, profile.subjects || []);
        if (configs?.length)
          upsertExamProfile(
            state,
            { ...profile, subjects: [...(profile.subjects || []), ...configs] },
            today
          );
      }
      return;
    }
    const configs = presetSubjectConfigs(preset, state.examBlueprint?.subjects || []);
    if (configs) {
      if (!state.examBlueprint) state.examBlueprint = { subjects: [], activeExamTags: [] };
      if (!state.examBlueprint.subjects) state.examBlueprint.subjects = [];
      state.examBlueprint.subjects.push(...configs);
      ctx.setActiveExamTags(state, tags, { configuredAt: nowISO() });
    }
    ensureCatalogExamProfiles(state, tags, today);
  }

  /** Seleção que cabe no plano: disciplinas novas além do limite ficam fora da prévia e da importação. */
  function selectionWithinLimit() {
    const full = editalImportFacade.preview(examImportState.subjectIds, examImportState.topicIds);
    const activeCount = (ctx.state.subjects || []).filter(
      (s: { archived?: boolean }) => !s?.archived
    ).length;
    const entries: Array<{ existing?: unknown; subject: { id: string; name: string } }> =
      full?.selection || [];
    const newSubjects = entries.filter(entry => !entry.existing).map(entry => entry.subject);
    const remaining = remainingSubjectSlots(activeCount);
    const beyondLimit = catalogSubjectsBeyondLimit(newSubjects, remaining);
    const subjectIds = new Set(examImportState.subjectIds);
    beyondLimit.forEach(subject => subjectIds.delete(subject.id));
    return { subjectIds, beyondLimit, maxSubjects: activeCount + remaining };
  }

  function syncExamSubjectCheckboxes() {
    syncExamSubjectCheckboxesView(ctx.document, examImportState, selectedExamPreset());
  }

  function renderExamImport() {
    const content = ctx.document.getElementById('examImportContent');
    const back = ctx.document.getElementById('examImportBackBtn');
    const next = ctx.document.getElementById('examImportNextBtn') as HTMLButtonElement | null;
    const preset = selectedExamPreset();
    let limited =
      examImportState.step === 2 || examImportState.step === 3 ? selectionWithinLimit() : null;
    // Na primeira vez no passo 2, desmarca de verdade o que não cabe: a lista mostra o que entra
    // e a pessoa troca uma disciplina por outra, em vez de ver tudo marcado e um corte escondido.
    if (examImportState.step === 2 && limited && limitLeftOut === null) {
      limitLeftOut = limited.beyondLimit.map(subject => subject.name);
      limited.beyondLimit.forEach(subject =>
        toggleExamSubject(examImportState, preset, subject.id, false)
      );
      if (limitLeftOut.length) {
        syncExamSubjectCheckboxes();
        limited = selectionWithinLimit();
      }
    }
    const stepLimitNotice =
      limited && (limited.beyondLimit.length || limitLeftOut?.length)
        ? {
            beyondLimit: limited.beyondLimit.map(subject => subject.name),
            leftOut: limitLeftOut || [],
            subjectLimit: limited.maxSubjects,
          }
        : null;
    const preview =
      examImportState.step === 3 && limited
        ? {
            ...editalImportFacade.preview(limited.subjectIds, examImportState.topicIds),
            beyondLimit: limited.beyondLimit.map(subject => subject.name),
            subjectLimit: limited.maxSubjects,
          }
        : null;
    const model = buildExamImportViewModel({
      state: examImportState,
      preset,
      presets: ctx.EXAM_PRESETS,
      topicLabel: ctx.topicExamScopeLabel,
      preview,
      stepLimitNotice,
    });
    const nextLabel = model.step === 3 ? 'Importar' : 'Continuar';
    const nextDisabled =
      model.step === 3
        ? preview.addedSubjects + preview.addedTopics + preview.metadataUpdates === 0
        : !model.canContinue;
    if (mountNode) {
      modalViewState.backHidden = model.step === 1;
      modalViewState.nextLabel = nextLabel;
      modalViewState.nextDisabled = nextDisabled;
      renderModal();
    } else {
      if (back) back.hidden = model.step === 1;
      if (next) {
        next.textContent = nextLabel;
        next.disabled = nextDisabled;
      }
    }
    if (content) {
      content.innerHTML = renderExamImportView(model, {
        escapeHtml,
        escapeAttr,
        renderBadges: ctx.examBadges || (() => ''),
        sourceLabel: (source: string) =>
          (ctx.EXAM_SOURCES as Record<string, any>)[source]?.label || source,
      });
    }
    if (model.step === 2) syncExamSubjectCheckboxes();
  }

  async function openExamImport(
    initialPreset: string | Record<string, any> | null = null,
    origin: string | null = null
  ) {
    try {
      await ctx.ensureExamCatalog();
      const requestedId = typeof initialPreset === 'string' ? initialPreset : initialPreset?.id;
      const preset = ctx.EXAM_PRESETS.find(item => item.id === requestedId) || ctx.EXAM_PRESETS[0];
      // Concurso já escolhido (página pública ou passo 1 do assistente): não pedir de novo.
      const chosenPreset =
        (origin === 'public_page' || origin === 'onboarding') &&
        Boolean(requestedId) &&
        preset?.id === requestedId;
      if (chosenPreset && ctx.ensureExamPreset) {
        await ctx.ensureExamPreset(preset.id);
      }
      examImportOrigin = origin;
      limitLeftOut = null;
      resetExamImportState(
        examImportState,
        preset,
        ctx.document.activeElement as HTMLElement | null
      );
      if (chosenPreset && Array.isArray(preset.subjects) && preset.subjects.length > 0) {
        examImportState.step = 2;
        selectExamTopics(examImportState, preset, () => true);
      }
      // 1º acesso com o concurso já escolhido: importa o edital inteiro direto, sem os modais de seleção
      // e de conferência (o ajuste fino fica em Disciplinas). Com disciplinas ou limite do plano, segue o modal.
      if (
        origin === 'onboarding' &&
        examImportState.step === 2 &&
        !(ctx.state.subjects || []).some((s: { archived?: boolean }) => !s?.archived)
      ) {
        editalImportFacade.begin(examImportState.presetId!);
        const { subjectIds, beyondLimit } = selectionWithinLimit();
        if (!beyondLimit.length) {
          const result = editalImportFacade.confirm(subjectIds, examImportState.topicIds);
          applyPresetBlueprintDefaults(preset);
          if (ctx.uiState?.onboarding) ctx.uiState.onboarding.presetId = preset.id;
          examImportOrigin = null;
          ctx.persistAndRender();
          ctx.resumeGuidedOnboarding?.('content');
          ctx.showToast(
            `Edital carregado: ${ctx.pluralize(result.addedSubjects, 'disciplina', 'disciplinas')} e ${ctx.pluralize(result.addedTopics, 'tópico', 'tópicos')}. Dá para tirar tópicos depois em Disciplinas.`
          );
          return;
        }
        editalImportFacade.cancel();
      }
      if (origin === 'onboarding' && ctx.suspendGuidedOnboarding) {
        ctx.suspendGuidedOnboarding();
      }
      editalImportFacade.begin(examImportState.presetId!);
      if (mountNode) {
        modalViewState.open = true;
      } else {
        ctx.document.getElementById('examImportOverlay')?.classList.add('show');
      }
      renderExamImport();
      if (examImportState.step === 2) {
        const focusTarget =
          ctx.document.getElementById('examImportSearch') ||
          ctx.document.getElementById('examImportNextBtn');
        focusTarget?.focus();
      } else {
        ctx.document.querySelector<HTMLElement>('[name="examPreset"]')?.focus();
      }
    } catch (error: any) {
      ctx.showToast(error.message || 'Não foi possível abrir a importação de edital.');
    }
  }

  function closeExamImport(_opts: { completed?: boolean } = {}) {
    if (mountNode && !modalViewState.open) return;
    const origin = examImportOrigin;
    editalImportFacade.cancel();
    if (mountNode) {
      modalViewState.open = false;
      renderModal();
    } else {
      ctx.document.getElementById('examImportOverlay')?.classList.remove('show');
    }
    if (origin === 'onboarding') {
      if (ctx.resumeGuidedOnboarding) {
        ctx.resumeGuidedOnboarding('content');
      }
    } else {
      examImportState.previousFocus?.focus();
    }
    examImportOrigin = null;
  }

  const innerController = createExamImportController({
    document: ctx.document,
    state: examImportState,
    getPreset: selectedExamPreset,
    facade: editalImportFacade,
    render: renderExamImport,
    close: () => closeExamImport(),
    onBeforeStepForward: async (step: number) => {
      if (step === 1 && ctx.ensureExamPreset && examImportState.presetId) {
        try {
          await ctx.ensureExamPreset(examImportState.presetId);
          editalImportFacade.begin(examImportState.presetId);
          return true;
        } catch (error) {
          ctx.showToast(
            error instanceof Error && error.message
              ? error.message
              : 'Não foi possível carregar este edital.'
          );
          return false;
        }
      }
      return true;
    },
    includeTopic: (action: string, topic: Record<string, any>) => {
      const tags = topic.examTags || [];
      return (
        action === 'all' ||
        (action === 'bb' && tags.includes(ctx.EXAM_TAGS.BB)) ||
        (action === 'caixa' && tags.includes(ctx.EXAM_TAGS.CAIXA)) ||
        (action === 'caixa-ti' && tags.includes(ctx.EXAM_TAGS.CAIXA_TI)) ||
        (action === 'common' && ctx.isCommonTopic(topic, [ctx.EXAM_TAGS.BB, ctx.EXAM_TAGS.CAIXA]))
      );
    },
    confirm: () => {
      const inOnboarding = examImportOrigin === 'onboarding';
      const fromPublicPage = examImportOrigin === 'public_page';
      const preset = selectedExamPreset();
      const result = editalImportFacade.confirm(
        selectionWithinLimit().subjectIds,
        examImportState.topicIds
      );
      applyPresetBlueprintDefaults(preset);
      if (ctx.uiState?.onboarding) {
        ctx.uiState.onboarding.presetId = preset.id;
      }
      ctx.persistAndRender();
      closeExamImport({ completed: true });
      if ((inOnboarding || fromPublicPage) && ctx.activateTab) {
        ctx.activateTab('dashboard');
      }
      ctx.showToast(
        `Edital carregado: ${ctx.pluralize(result.addedSubjects, 'disciplina nova', 'disciplinas novas')} e ${ctx.pluralize(result.addedTopics, 'tópico novo', 'tópicos novos')}.`
      );
    },
  });

  return {
    state: examImportState,
    facade: editalImportFacade,
    selectedExamPreset,
    applyPresetBlueprintDefaults,
    syncExamSubjectCheckboxes,
    renderExamImport,
    openExamImport,
    closeExamImport,
    mount() {
      innerController.mount();
    },
  };
}
