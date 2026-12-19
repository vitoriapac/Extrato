import { createClock } from '../../../core/clock.js';
import {
  guardEntitlementLimit,
  isEntitlementAllowed,
} from '../../../application/billing/paywall-triggers.js';
import { revealEditingField } from './reveal-editing-field.js';
import { h } from 'preact';
import { mountPreact } from '../../preact-mount.js';
import { createQuestionController } from '../../../application/questions/question-controller.js';
import { createEditableCollectionController } from '../../controllers/editable-collection-controller.js';
import { buildQuestionViewModel } from '../../view-models/question-view-model.js';
import { createQuestionsController } from './questions-controller.js';
import type { QuestionItem } from './QuestionLogTable.js';
import { PlateauDetectorCard } from './PlateauDetectorCard.js';
import { buildPlateauDetectorViewModel } from '../../../application/analytics/build-plateau-detector-view-model.js';
import { runUndoable } from '../../undoable.js';
import { DEFAULT_PAGE_SIZE } from '../../progressive-list.js';
import { normalizeBanca, normalizeQuestionMinutes } from '../../../domain/questions/bancas.js';
import { addLocalDays } from '../../../core/date-utils.js';
import {
  normalizeQuestionBlank,
  questionErrorCount,
} from '../../../domain/diagnostics/error-categories.js';
import {
  buildExamFitAnalysis,
  EXAM_FIT_WINDOW_DAYS,
} from '../../../application/questions/build-exam-fit-analysis.js';
import { calculateFreshVsRetryStats } from '../../../domain/analytics/study-metrics.js';
import { ExamFitCard, CebraspeRiskStrip } from './ExamFitCard.js';
import {
  QUICK_QUESTION_OPEN_EVENT,
  QuickQuestionEntryBar,
  type QuickQuestionEntryPayload,
} from '../../components/QuickQuestionEntryBar.js';
import {
  DEFAULT_QUESTION_LOG_FILTERS,
  collectQuestionLogBancas,
  filterQuestionLog,
  type QuestionLogFilters,
} from '../../../domain/questions/question-log-filter.js';
import { QuestionLogFilterBar } from './QuestionLogFilterBar.js';
import { showQuestionsSection, wireQuestionsSectionNav } from './questions-section-nav.js';
import { showActionToastViaEvent } from '../../action-toast.js';

export function calcAcertoPct(correct: number, resolved: number): number {
  const r = Number(resolved) || 0;
  const c = Number(correct) || 0;
  if (r <= 0) return 0;
  return Math.round((c / r) * 1000) / 10;
}

export function cloneRecord<T>(record: T): T | null {
  return record ? JSON.parse(JSON.stringify(record)) : null;
}

export interface QuestionsTabControllerContext {
  document: Document;
  window?: Window;
  state: any;
  listViewState: {
    questionsPage: number;
    simulationsPage: number;
    [key: string]: any;
  };
  questionService: any;
  errorCategories: Record<string, { icon: string; label: string }>;
  errorNotebookController?: any;
  renderQuestionAnalytics?: () => void;
  simulationEditController?: any;
  openBreakdownIds?: Set<string>;
  persistAndRender: () => void;
  showToast: (msg: string) => void;
  showConfirm: (msg: string, onConfirm: () => void) => void;
  formatDatePt: (dateStr: string) => string;
  getSubjectName?: (id: string) => string;
  getTopicName?: (id: string) => string;
  entitySubjectId?: (item: any) => string | null;
  activeSubjects: () => any[];
  subjectsForSelection?: (selectedId?: string | null) => any[];
  topicsForSelection?: (subjectId?: string | null, selectedTopicId?: string | null) => any[];
  isMobileLayout?: () => boolean;
  uid?: (prefix: string) => string;
  todayISO?: () => string;
  nowISO?: () => string;
  activateTab?: (tab: string) => void;
  escapeHtml?: (s: string) => string;
  escapeAttr?: (s: string) => string;
}

export function createQuestionsTabController(ctx: QuestionsTabControllerContext) {
  const openQuestionErrorIds = new Set<string>();
  let questionFilters: QuestionLogFilters = { ...DEFAULT_QUESTION_LOG_FILTERS };
  let questionPageSize = DEFAULT_PAGE_SIZE;

  const uid =
    ctx.uid ||
    ((prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowISO = ctx.nowISO || (() => new Date().toISOString());
  const todayISO = ctx.todayISO || createClock().today;
  const escapeHtml =
    ctx.escapeHtml ||
    ((str: string) =>
      String(str || '').replace(
        /[&<>"']/g,
        c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c
      ));
  const escapeAttr =
    ctx.escapeAttr ||
    ((str: string) =>
      String(str || '').replace(
        /[&<>"']/g,
        c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c
      ));
  const entitySubjectId =
    ctx.entitySubjectId || ((item: any) => item?.subjectId || item?.subjectRef || null);
  const getSubjectName = ctx.getSubjectName || ((_id: string) => 'Disciplina');
  const getTopicName = ctx.getTopicName || ((_id: string) => 'Tópico');

  function emptyErrorBreakdown(): Record<string, number> {
    return Object.fromEntries(Object.keys(ctx.errorCategories).map(key => [key, 0]));
  }

  function normalizeErrorBreakdown(question: Record<string, any>): Record<string, number> {
    const normalized = emptyErrorBreakdown();
    Object.keys(normalized).forEach(key => {
      normalized[key] = Math.max(0, Math.floor(Number(question?.errorBreakdown?.[key]) || 0));
    });
    const realErrors = questionErrorCount(question);
    let excess = Object.values(normalized).reduce((sum, value) => sum + value, 0) - realErrors;
    [...Object.keys(normalized)].reverse().forEach(key => {
      if (excess <= 0) return;
      const cut = Math.min(normalized[key], excess);
      normalized[key] -= cut;
      excess -= cut;
    });
    question.errorBreakdown = normalized;
    return normalized;
  }

  const questionCrudController = createQuestionController({
    service: ctx.questionService,
    onChange: () => {},
  });

  const questionEditController = createEditableCollectionController({
    service: ctx.questionService,
    clone: cloneRecord,
    render: renderQuestoes,
    normalize: (draft: Record<string, any>) => {
      draft.resolved = Math.max(0, Math.floor(Number(draft.resolved) || 0));
      draft.correct = Math.max(0, Math.min(Math.floor(Number(draft.correct) || 0), draft.resolved));
      draft.blank = normalizeQuestionBlank(draft);
      normalizeErrorBreakdown(draft);
      draft.banca = normalizeBanca(draft.banca);
      draft.minutes = normalizeQuestionMinutes(draft.minutes);
      draft.retry = draft.retry === true;
      return draft;
    },
    onSaved: () => {
      ctx.persistAndRender();
      ctx.showToast('Registro atualizado.');
    },
  });

  function toggleQuestionErrors(id: string): void {
    if (openQuestionErrorIds.has(id)) {
      openQuestionErrorIds.delete(id);
    } else {
      openQuestionErrorIds.add(id);
    }
    renderQuestoes();
    if (ctx.renderQuestionAnalytics) {
      ctx.renderQuestionAnalytics();
    }
  }

  function questionCategorizedErrors(question: Record<string, any>): number {
    return Object.values(normalizeErrorBreakdown(question)).reduce((sum, value) => sum + value, 0);
  }

  function questionViewModel(q: Record<string, any>) {
    return buildQuestionViewModel(q, {
      formatDate: ctx.formatDatePt,
      getSubjectName,
      getTopicName,
      subjectIdOf: entitySubjectId,
      accuracy: calcAcertoPct,
    });
  }

  function editQuestion(id: string): void {
    showQuestionsSection(ctx.document, 'questoes');
    questionEditController.begin(id);
  }

  function cancelQuestionEdit(): void {
    questionEditController.cancel();
  }

  function updateQuestionDraft(field: string, value: any): void {
    const draft = questionEditController.state.draft;
    if (!draft) return;
    questionEditController.update(
      field,
      field === 'resolved' || field === 'correct' || field === 'blank'
        ? Math.max(0, Math.floor(Number(value) || 0))
        : value
    );
    if (
      field === 'subjectId' &&
      draft.topicId &&
      ctx.topicsForSelection &&
      !ctx.topicsForSelection(value, draft.topicId).some((t: any) => t.id === draft.topicId)
    ) {
      draft.topicId = null;
    }
    if (field === 'resolved' || field === 'correct') clampDraftCorrect();
    if (field === 'subjectId') renderQuestoes();
  }

  // Correct answers never exceed resolved ones; typing keeps focus, so only the other field is patched.
  function clampDraftCorrect(): void {
    const draft = questionEditController.state.draft;
    if (!draft || draft.correct <= draft.resolved) return;
    draft.correct = draft.resolved;
    const input = ctx.document.getElementById('questionDraft-correct') as HTMLInputElement | null;
    if (input) input.value = String(draft.correct);
  }

  function stepQuestionDraft(field: 'resolved' | 'correct', delta: number): void {
    const draft = questionEditController.state.draft;
    if (!draft) return;
    const next = Math.max(0, (Number(draft[field]) || 0) + delta);
    questionEditController.update(
      field,
      field === 'correct' ? Math.min(next, draft.resolved) : next
    );
    clampDraftCorrect();
    renderQuestoes();
    (ctx.document.getElementById(`questionDraft-${field}`) as HTMLInputElement | null)?.focus();
  }

  function saveQuestionEdit(): void {
    const savedId = questionEditController.state?.editingId;
    if (!questionEditController.save()) {
      cancelQuestionEdit();
      return;
    }
    const saved = (ctx.state.questoes || []).find(
      (q: { id?: string; subjectId?: string | null }) => q.id === savedId
    );
    const errors = saved ? questionErrorCount(saved) : 0;
    if (saved && saved.subjectId && errors > 0 && ctx.errorNotebookController?.openForQuestion) {
      showActionToastViaEvent(ctx.document, {
        message: `Questões salvas: ${errors} ${errors === 1 ? 'erro' : 'erros'}. Anote o motivo para não repetir.`,
        actionLabel: 'Anotar erro',
        // Motivo do erro é a contagem leve da linha (Não sabia, Desatenção...), não um flashcard com enunciado.
        onAction: () => openQuestionErrorReasons(String(saved.id)),
      });
    }
  }

  function openQuestionErrorReasons(id: string): void {
    if (!openQuestionErrorIds.has(id)) toggleQuestionErrors(id);
    const toggle = ctx.document.querySelector<HTMLElement>(
      `[data-delegated-click="toggleQuestionErrors('${id}')"]`
    );
    toggle?.scrollIntoView({ block: 'center' });
    const row = toggle?.closest('tr');
    row?.nextElementSibling?.querySelector<HTMLInputElement>('input')?.focus();
  }

  function createFlashcardFromQuestion(id: string): void {
    ctx.errorNotebookController?.openForQuestion?.(id);
  }

  function renderQuestoes(): void {
    const body = ctx.document.getElementById('questoesBody');
    if (!body) return;

    if (ctx.errorNotebookController && ctx.errorNotebookController.syncView?.()) {
      return;
    }

    const allQuestions = (ctx.state.questoes || []) as QuestionItem[];
    const filteredQuestions = filterQuestionLog(allQuestions, questionFilters, todayISO());

    const filterMount = ctx.document.getElementById('questionsFilterBarMount');
    if (filterMount) {
      const filterSubjects = (
        ctx.subjectsForSelection ? ctx.subjectsForSelection() : ctx.activeSubjects()
      ).map((s: any) => ({ id: s.id, name: s.name }));
      mountPreact(
        h(QuestionLogFilterBar, {
          filters: questionFilters,
          pageSize: questionPageSize,
          totalCount: allQuestions.length,
          filteredCount: filteredQuestions.length,
          subjects: filterSubjects,
          bancas: collectQuestionLogBancas(allQuestions),
          onChangeFilters: next => {
            questionFilters = next;
            ctx.listViewState.questionsPage = 1;
            renderQuestoes();
          },
          onChangePageSize: nextSize => {
            questionPageSize = nextSize;
            ctx.listViewState.questionsPage = 1;
            renderQuestoes();
          },
          onClearFilters: () => {
            questionFilters = { ...DEFAULT_QUESTION_LOG_FILTERS };
            ctx.listViewState.questionsPage = 1;
            renderQuestoes();
          },
        }),
        filterMount
      );
    }

    const controller = createQuestionsController({
      state: ctx.state,
      filteredQuestions,
      pageSize: questionPageSize,
      listViewState: ctx.listViewState,
      questionEditController,
      simulationEditController: ctx.simulationEditController || {
        state: { editingId: null, draft: null },
      },
      openQuestionErrorIds,
      openBreakdownIds: ctx.openBreakdownIds || new Set(),
      errorCategories: ctx.errorCategories,
      isMobileLayout: ctx.isMobileLayout,
      questionViewModel,
      questionCategorizedErrors,
      getSubjectOptionsHtml: subjectId =>
        (ctx.subjectsForSelection ? ctx.subjectsForSelection(subjectId) : [])
          .map(
            (s: any) =>
              `<option value="${escapeAttr(s.id)}" ${s.id === subjectId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
          )
          .join(''),
      getTopicOptionsHtml: (subjectId, topicId) =>
        (ctx.topicsForSelection ? ctx.topicsForSelection(subjectId, topicId) : [])
          .map(
            (t: any) =>
              `<option value="${escapeAttr(t.id)}" ${t.id === topicId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
          )
          .join(''),
    });

    mountPreact(controller.buildQuestionsVNode(), body);

    const quickEntryMount = ctx.document.getElementById('quickQuestionEntryMount');
    if (quickEntryMount) {
      const activeSubjects = (
        ctx.subjectsForSelection ? ctx.subjectsForSelection() : ctx.activeSubjects()
      ) as Array<{ id: string; name: string }>;
      const newestWithSubject = [
        ...((ctx.state.questoes || []) as Array<{
          createdAt?: string;
          date?: string;
          subjectId?: string | null;
          banca?: string | null;
        }>),
      ]
        .sort((a, b) =>
          String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || ''))
        )
        .find(q => q.subjectId && activeSubjects.some(s => s.id === q.subjectId));
      const defaultBanca =
        ctx.state.metas?.examBanca ||
        ctx.state.examBlueprint?.banca ||
        newestWithSubject?.banca ||
        null;
      // Quem acabou de estudar registra as questões daquele tópico: disciplina e tópico já vêm prontos.
      const lastStudied = [
        ...((ctx.state.studySessions || []) as Array<{
          createdAt?: string;
          date?: string;
          subjectId?: string | null;
          topicId?: string | null;
        }>),
      ]
        .sort((a, b) =>
          String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || ''))
        )
        .find(item => item.subjectId && activeSubjects.some(sub => sub.id === item.subjectId));
      // Sem sessão nem questão ainda: a atividade de questões (ou a primeira) do plano de hoje.
      const todayItems =
        (
          (ctx.state.dailyPlans || []) as Array<{
            date?: string;
            items?: Array<{ type?: string; subjectId?: string | null; topicId?: string | null }>;
          }>
        ).find(plan => plan.date === todayISO())?.items || [];
      const plannedToday =
        !lastStudied && !newestWithSubject
          ? todayItems.find(item => item.type === 'questions') || todayItems[0]
          : null;
      const lastIsNewer =
        lastStudied &&
        String(lastStudied.createdAt || lastStudied.date || '') >=
          String(newestWithSubject?.createdAt || newestWithSubject?.date || '');
      mountPreact(
        h(QuickQuestionEntryBar, {
          subjects: activeSubjects,
          topicsForSubject: (subId: string) =>
            ctx.topicsForSelection ? ctx.topicsForSelection(subId, null) : [],
          defaultSubjectId:
            (lastIsNewer ? lastStudied?.subjectId : newestWithSubject?.subjectId) ||
            plannedToday?.subjectId ||
            activeSubjects[0]?.id ||
            null,
          defaultTopicId: lastIsNewer
            ? lastStudied?.topicId || null
            : plannedToday?.topicId || null,
          expressByDefault: (ctx.state.questoes || []).length > 0,
          topicCountsForExam: (ctx.state.examBlueprint?.activeExamTags || []).length > 0,
          defaultBanca,
          todayDate: todayISO(),
          scoringMode:
            ctx.state.examBlueprint?.scoringMode === 'certo-errado' ? 'certo-errado' : 'padrao',
          freshVsRetryStats: calculateFreshVsRetryStats(ctx.state.questoes || [], todayISO(), 30),
          onSaveBatch: records => {
            runUndoable(`${records.length} registro(s) do caderno misto salvos.`, () => {
              records.forEach(record => {
                questionCrudController.create({
                  id: uid('question'),
                  ...record,
                  recommendationId: null,
                  createdAt: nowISO(),
                });
              });
            });
          },
          onSaveEntry: (entry: QuickQuestionEntryPayload) => {
            runUndoable('Questões registradas no histórico.', () => {
              questionCrudController.create({
                id: uid('question'),
                date: todayISO(),
                subjectId: entry.subjectId,
                topicId: entry.topicId,
                resolved: entry.resolved,
                correct: entry.correct,
                blank:
                  entry.blank != null
                    ? entry.blank
                    : ctx.state.examBlueprint?.scoringMode === 'certo-errado'
                      ? 0
                      : null,
                errorBreakdown: emptyErrorBreakdown(),
                banca: entry.banca,
                minutes: entry.minutes,
                retry: entry.retry,
                recommendationId: null,
                createdAt: nowISO(),
              });
            });
          },
        }),
        quickEntryMount
      );
    }

    const examFitModel = buildExamFitAnalysis({
      questions: ctx.state.questoes || [],
      subjects: ctx.state.subjects || [],
      blueprint: ctx.state.examBlueprint || null,
      fromDate: addLocalDays(todayISO(), 1 - EXAM_FIT_WINDOW_DAYS) || todayISO(),
    });
    const cebraspeStripMount = ctx.document.getElementById('cebraspeRiskStripMount');
    if (cebraspeStripMount) {
      if (examFitModel.risk) {
        cebraspeStripMount.hidden = false;
        mountPreact(h(CebraspeRiskStrip, { risk: examFitModel.risk }), cebraspeStripMount);
      } else {
        cebraspeStripMount.hidden = true;
        if (typeof cebraspeStripMount.replaceChildren === 'function') {
          cebraspeStripMount.replaceChildren();
        }
      }
    }
    const examFitMount = ctx.document.getElementById('examFitMount');
    if (examFitMount) {
      mountPreact(
        h(ExamFitCard, {
          model: examFitModel,
          locked: !isEntitlementAllowed({ kind: 'banca_analysis' }),
          onUnlock: () => guardEntitlementLimit({ kind: 'banca_analysis' }),
        }),
        examFitMount
      );
    }

    const plateauMount = ctx.document.getElementById('plateauDetectorMount');
    if (plateauMount) {
      const plateauModel = buildPlateauDetectorViewModel({
        subjects: ctx.state.subjects || [],
        questoes: ctx.state.questoes || [],
      });
      mountPreact(
        h(PlateauDetectorCard, {
          model: plateauModel,
          onOpenErrorNotebook: () => {
            const toggle = ctx.document.getElementById('errorNotebookToggleBtn');
            toggle?.click();
          },
          onScheduleReview: () => {
            if (ctx.activateTab) ctx.activateTab('agenda');
          },
        }),
        plateauMount
      );
    }
  }

  function addQuestaoRow(initial: any = {}) {
    // O registro novo aparece na vista de questões, não atrás do Caderno de Erros.
    ctx.errorNotebookController?.setActive(false);
    showQuestionsSection(ctx.document, 'questoes');
    // The subject of the latest record comes first: most sessions log the same subject in a row.
    const active = ctx.activeSubjects();
    const newestFirst = [...(ctx.state.questoes || [])].sort((x: any, y: any) =>
      String(y.createdAt || y.date).localeCompare(String(x.createdAt || x.date))
    );
    const lastSubjectId = newestFirst.find(
      (q: any) => q.subjectId && active.some((s: any) => s.id === q.subjectId)
    )?.subjectId;
    // Quem treina para uma prova costuma repetir a banca: a última usada já vem preenchida.
    // Sem registro anterior com banca, vale a banca da prova (antes o 1º registro ficava sem banca).
    const lastBanca =
      newestFirst.find((q: any) => q.banca)?.banca ||
      ctx.state.metas?.examBanca ||
      ctx.state.examBlueprint?.banca ||
      null;
    const subjectId = initial.subjectId || lastSubjectId || active[0]?.id || null;
    // Com um único tópico possível, já o seleciona para reduzir o atrito do primeiro registro.
    let topicId = initial.topicId || null;
    if (!topicId && subjectId && ctx.topicsForSelection) {
      const options = ctx.topicsForSelection(subjectId, null) || [];
      if (options.length === 1) topicId = options[0].id;
    }
    const question = {
      id: uid('question'),
      date: todayISO(),
      subjectId,
      topicId,
      resolved: 0,
      correct: 0,
      errorBreakdown: emptyErrorBreakdown(),
      banca: initial.banca || lastBanca,
      minutes: null,
      retry: false,
      // Na prova certo/errado o branco é parte do registro; nas demais fica ausente.
      blank: ctx.state.examBlueprint?.scoringMode === 'certo-errado' ? 0 : null,
      recommendationId: initial.recommendationId || null,
      createdAt: nowISO(),
      unsaved: true,
    };
    questionCrudController.create(question);
    questionFilters = { ...DEFAULT_QUESTION_LOG_FILTERS };
    // A linha nova entra em edição na página em que a ordenação por data a colocar.
    const index = [...(ctx.state.questoes || [])]
      .sort((a: any, b: any) => (b.date || '').localeCompare(a.date || ''))
      .findIndex((item: any) => item.id === question.id);
    ctx.listViewState.questionsPage = Math.floor(Math.max(0, index) / questionPageSize) + 1;
    questionEditController.begin(question.id, { isNew: true });
    // A linha abre onde a ordenação a pôs, às vezes fora da tela: leva a pessoa até ela.
    revealEditingField(ctx.document, 'questionDraft-resolved');
    return question;
  }

  function deleteQuestaoRow(id: string): void {
    runUndoable('Registro excluído.', () => {
      questionCrudController.remove(id);
      openQuestionErrorIds.delete(id);
      questionEditController.reset();
    });
  }

  function updateQuestionError(id: string, key: string, value: any): void {
    const question = (ctx.state.questoes || []).find((q: any) => q.id === id);
    if (!question || !ctx.errorCategories[key]) return;
    normalizeErrorBreakdown(question);
    const realErrors = questionErrorCount(question);
    const others = Object.entries(question.errorBreakdown!).reduce(
      (sum, [category, count]) => (category === key ? sum : sum + (count as number)),
      0
    );
    const requested = Math.max(0, Math.floor(Number(value) || 0));
    const allowed = Math.max(0, realErrors - others);
    question.errorBreakdown![key] = Math.min(requested, allowed);
    if (requested > allowed) ctx.showToast('A categorização foi limitada ao total real de erros.');
    ctx.persistAndRender();
  }

  function bindEvents(): void {
    wireQuestionsSectionNav(ctx.document, () => {
      if (ctx.errorNotebookController?.isActive?.()) {
        ctx.errorNotebookController.setActive(false);
        renderQuestoes();
      }
    });
    ctx.document
      .getElementById('addQuestaoRowBtn')
      ?.addEventListener('click', () => addQuestaoRow());
    ctx.document.getElementById('errorNotebookToggleBtn')?.addEventListener('click', () => {
      showQuestionsSection(ctx.document, 'questoes');
      ctx.errorNotebookController?.toggle();
      renderQuestoes();
    });
    for (const [id, detail] of [
      ['pastePlatformStatsBtn', 'paste'],
      ['quickQuestionBatchBtn', 'batch'],
    ])
      ctx.document
        .getElementById(id)
        ?.addEventListener('click', () =>
          ctx.document.dispatchEvent(new CustomEvent(QUICK_QUESTION_OPEN_EVENT, { detail }))
        );
  }

  return {
    bindEvents,
    openQuestionErrorIds,
    questionEditController,
    questionCrudController,
    emptyErrorBreakdown,
    normalizeErrorBreakdown,
    toggleQuestionErrors,
    questionCategorizedErrors,
    questionViewModel,
    editQuestion,
    cancelQuestionEdit,
    updateQuestionDraft,
    stepQuestionDraft,
    saveQuestionEdit,
    renderQuestoes,
    addQuestaoRow,
    deleteQuestaoRow,
    updateQuestionError,
    createFlashcardFromQuestion,
  };
}
