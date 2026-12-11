import { h } from 'preact';
import { guardEntitlementLimit } from '../../../application/billing/paywall-triggers.js';
import { mountPreact } from '../../preact-mount.js';
import { ExamClassificationModal } from '../../modals/ExamClassificationModal.js';
import { syncDialogOpen } from '../../primitives/dialog.js';
import { buildExamConfigurationAudit } from '../../../application/exam-intelligence/build-exam-configuration-audit.js';
import { renderExamConfigurationAudit } from '../../renderers/exam-configuration-audit-renderer.js';
import { countRemainingTopics, renderTopicUniverse } from '../../performance/topic-universe.js';
import { buildExamMatrix } from '../../../application/exam-intelligence/build-exam-matrix.js';
import { renderExamMatrix } from '../../renderers/exam-matrix-renderer.js';
import { renderExamBlueprintConfigView } from '../../renderers/exam-blueprint-config-renderer.js';
import { buildExamDataQuality } from '../../../application/exam-intelligence/build-exam-data-quality.js';
import { renderExamDataQuality } from '../../renderers/exam-data-quality-renderer.js';
import { buildExamIntelligenceViewModel } from '../../../application/exam-intelligence/build-exam-intelligence-view-model.js';
import { renderExamIntelligence } from '../../renderers/exam-intelligence-renderer.js';
import { renderExamClassificationReview } from '../../renderers/exam-classification-review-renderer.js';
import { reviewExamClassification } from '../../../application/exam-intelligence/review-exam-classification.js';
import { buildExamMasteryMatrix } from '../../../domain/analytics/exam-mastery-matrix.js';
import {
  draftExamProfile,
  removeExamProfile,
  setExamFocusOverride,
  upsertExamProfile,
} from '../../../application/exams/exam-profiles-sync.js';
import type { ExamProfile } from '../../../core/types.js';
import { ExamExtraPhasesCard } from '../../components/ExamExtraPhasesCard.js';
import { ExamProfilesPanel, type ExamProfileDraft } from '../../components/ExamProfilesPanel.js';
import { ExamIntelligenceOverview, HtmlFragment } from './ExamMatrixWidgets.js';
import { isTopicInExamScope, studiedTopicsOutsideScope } from '../../../domain/exams/exam-scope.js';
import { isSameWeek, localDateISO } from '../../../application/selectors/app-selectors.js';

/** Ids de prova que aparecem em ao menos um tópico (examTags). */
export function scopedProfileIds(
  subjects: Array<{ topics?: Array<{ examTags?: string[] }> }> | undefined
): string[] {
  return [...new Set((subjects || []).flatMap(s => s.topics || []).flatMap(t => t.examTags || []))];
}

/** O aviso "plano mantido" só vale para um plano confirmado e não desfeito da semana corrente. */
export function hasConfirmedPlanThisWeek(
  plans: Array<{ confirmedAt?: string | null; undoneAt?: string | null }> | undefined,
  today: string
): boolean {
  return (plans || []).some(
    plan => plan.confirmedAt && !plan.undoneAt && isSameWeek(localDateISO(plan.confirmedAt), today)
  );
}

/** Mantém o retorno da ação ("Prova arquivada.") e acrescenta o aviso quando há plano da semana. */
export function examChangeToast(done: string, planKept: boolean, added: boolean): string {
  if (!planKept) return done;
  const why = added ? 'com a nova prova' : 'com a alteração nas provas';
  return `${done} As prioridades mudaram ${why}; o plano desta semana continua como está.`;
}

export interface ExamMatrixControllerContext {
  document: Document;
  window: Window;
  getState: () => any;
  examEvidenceContext: () => { questions: { included: any[] }; [key: string]: any };
  intelligenceCandidates: () => any[];
  examScopedTopics: () => any[];
  activeTopics: () => any[];
  activeSubjects: () => any[];
  currentAchievementProjection: () => { model: any; [key: string]: any };
  nowISO: () => string;
  todayISO?: () => string;
  planStartDate?: () => string | null;
  idGenerator: (prefix?: string) => string;
  escapeHtml: (text: string) => string;
  escapeAttr: (text: string) => string;
  formatDatePt: (date: string) => string;
  showToast: (message: string) => void;
  showConfirm?: (
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    options?: { title?: string; confirmLabel?: string }
  ) => void;
  persistAndRender: () => void;
  captureReadinessBeforeStrategy: (reason: string) => void;
  invalidatePlanPreview: () => void;
  resetRecordListLimits: () => void;
  updateExamBlueprint?: (field: string, value: any) => void;
  getProgressiveLists?: () => any;
  EXAM_TAGS: any;
  EXAM_SOURCES: any;
}

export function createExamMatrixController(ctx: ExamMatrixControllerContext) {
  const examMatrixFilters: Record<string, any> = {
    scope: 'active',
    board: 'all',
    year: 'all',
    role: 'all',
    subject: 'all',
    search: '',
    sort: 'incidence',
    mode: 'quadrants',
  };
  let selectedExamMatrixTopicId: string | null = null;

  const mountNode =
    typeof globalThis.document !== 'undefined' &&
    ctx.document === globalThis.document &&
    typeof ctx.document?.createElement === 'function'
      ? ctx.document.getElementById('examClassificationMount')
      : null;

  let examClassificationFilter = 'all';
  let examClassificationPage = 0;
  let examClassificationPreviousFocus: HTMLElement | null = null;
  let classificationOpen = false;

  function renderClassificationModal() {
    if (!mountNode) return;
    mountPreact(
      h(ExamClassificationModal, {
        open: classificationOpen,
        onClose: () => closeExamClassificationReview(),
      }),
      mountNode
    );
    syncDialogOpen(ctx.document, 'examClassificationOverlay', classificationOpen);
  }

  function buildCurrentModel(filters: Record<string, any>) {
    const personal = new Map<string, { total: number; correct: number }>();
    for (const record of ctx.examEvidenceContext().questions.included) {
      const entry = personal.get(record.topicId) || { total: 0, correct: 0 };
      entry.total += Math.max(0, Number(record.resolved) || 0);
      entry.correct += Math.max(
        0,
        Math.min(Number(record.resolved) || 0, Number(record.correct) || 0)
      );
      personal.set(record.topicId, entry);
    }

    const metricsByTopic = Object.fromEntries(
      ctx.intelligenceCandidates().map((item: any) => {
        const data = personal.get(item.topicId);
        return [
          item.topicId,
          {
            mastery: item.mastery,
            retention: item.retention,
            trend: item.trend,
            priority: item.score,
            personalQuestionCount: data?.total || 0,
            personalAccuracy: data?.total ? Math.round((data.correct / data.total) * 100) : null,
          },
        ];
      })
    );

    const auditMatchesScope =
      filters.scope === 'active' && ['board', 'year', 'role'].every(key => filters[key] === 'all');
    const state = ctx.getState();
    const auditByTopic = auditMatchesScope
      ? Object.fromEntries(
          buildExamConfigurationAudit({
            topics: ctx.examScopedTopics(),
            blueprint: state.examBlueprint,
            exams: state.exams,
            examQuestions: state.examQuestions,
          }).rows.map((row: any) => [row.topicId, row])
        )
      : {};

    return buildExamMatrix({
      topics: ctx.activeTopics(),
      exams: state.exams,
      examQuestions: state.examQuestions,
      activeExamTags: state.examBlueprint?.activeExamTags || [],
      filters,
      metricsByTopic,
      auditByTopic,
    });
  }

  function renderHistoricalExamMatrix() {
    const container = ctx.document.getElementById('examHistoricalMatrix');
    if (!container) return;
    const advancedWasOpen = container.querySelector<HTMLDetailsElement>(
      '.exam-matrix-more-filters'
    )?.open;

    // Os quadrantes são a parte mais longa: nascem fechados em qualquer largura, e a escolha do aluno sobrevive ao redesenho.
    const quadrantsWasOpen = container.querySelector<HTMLDetailsElement>(
      'details.exam-matrix-quadrants-fold'
    )?.open;

    const model = buildCurrentModel(examMatrixFilters);

    if (!model.rows.some((row: any) => row.topicId === selectedExamMatrixTopicId))
      selectedExamMatrixTopicId = null;

    // Trocar um filtro redesenha a matriz: a dobra dos filtros continua como o aluno a deixou.
    const filtersWereOpen = Boolean(
      container.querySelector?.('details.exam-matrix-filters-fold[open]')
    );
    mountPreact(
      h(HtmlFragment, {
        html: renderExamMatrix(model, { selectedTopicId: selectedExamMatrixTopicId }),
      }),
      container
    );
    if (filtersWereOpen)
      (
        container.querySelector?.('details.exam-matrix-filters-fold') as HTMLDetailsElement | null
      )?.setAttribute('open', '');
    const quadrantsFold = container.querySelector<HTMLDetailsElement>(
      'details.exam-matrix-quadrants-fold'
    );
    if (quadrantsFold) quadrantsFold.open = quadrantsWasOpen ?? false;
    const opportunity = ctx.document.getElementById('examOpportunity');
    // Uma prioridade só: a "Maior oportunidade na banca" não tem mais bloco próprio; a lista dos quadrantes já a mostra.
    if (opportunity) mountPreact(null, opportunity);

    const advanced = container.querySelector<HTMLDetailsElement>('.exam-matrix-more-filters');
    if (advanced)
      // Fechada por padrão (como os outros Filtros); a escolha da pessoa sobrevive ao redesenho.
      advanced.open = advancedWasOpen ?? false;

    for (const [key, value] of Object.entries(examMatrixFilters)) {
      const select = container.querySelector<HTMLSelectElement>(
        `[data-exam-matrix-filter="${key}"]`
      );
      if (select && [...select.options].some(option => option.value === String(value)))
        select.value = String(value);
    }
  }

  function renderExamIntelligenceSection() {
    const state = ctx.getState();
    const quality = ctx.document.getElementById('examDataQuality');
    const qualityModel = buildExamDataQuality({
      exams: state.exams,
      examQuestions: state.examQuestions,
      topics: ctx.examScopedTopics(),
      blueprint: state.examBlueprint,
    });
    if (quality)
      mountPreact(h(HtmlFragment, { html: renderExamDataQuality(qualityModel) }), quality);

    const scopedTopics = ctx.examScopedTopics();
    const overview = ctx.document.getElementById('examIntelligenceOverview');
    if (overview) {
      overview.hidden = !qualityModel.examCount;
      mountPreact(
        qualityModel.examCount
          ? h(ExamIntelligenceOverview, {
              mappedTopics: qualityModel.mappedTopics,
              eligibleTopics: qualityModel.eligibleTopics,
              topicUniverseHtml: renderTopicUniverse({
                inScope: scopedTopics.length,
                remaining: countRemainingTopics(scopedTopics),
                mapped: qualityModel.mappedTopics,
              }),
            })
          : null,
        overview
      );
    }

    const audit = ctx.document.getElementById('examConfigurationAudit');
    if (audit)
      mountPreact(
        h(HtmlFragment, {
          html: renderExamConfigurationAudit(
            buildExamConfigurationAudit({
              topics: ctx.examScopedTopics(),
              blueprint: state.examBlueprint,
              exams: state.exams,
              examQuestions: state.examQuestions,
            })
          ),
        }),
        audit
      );

    const evidence = ctx.document.getElementById('examIntelligenceSummary');
    if (evidence)
      mountPreact(
        h(HtmlFragment, {
          html: renderExamIntelligence(
            buildExamIntelligenceViewModel({
              topics: ctx.examScopedTopics(),
              blueprint: state.examBlueprint,
              exams: state.exams,
              examQuestions: state.examQuestions,
            }),
            { projection: ctx.currentAchievementProjection().model }
          ),
        }),
        evidence
      );

    renderHistoricalExamMatrix();
  }

  function topicExamMetricForActiveScope(topic: Record<string, any>) {
    const state = ctx.getState();
    const active = state.examBlueprint?.activeExamTags || [];
    const entries = Object.entries(topic.examMetrics || {}).filter(
      ([profile]) => !active.length || active.some((tag: string) => profile.startsWith(tag))
    );
    return (entries[0]?.[1] as Record<string, any>) || null;
  }

  function renderExamMasteryMatrix() {
    const el = ctx.document.getElementById('examMasteryMatrix');
    if (!el) return;
    const candidates = ctx.intelligenceCandidates();
    const metrics = Object.fromEntries(
      candidates.map((c: any) => [
        c.topicId,
        {
          coverage: c.coverage,
          mastery: { value: c.mastery, confidence: c.evidenceStrength },
          retention: { value: c.retention },
          trend: c.trend,
          priority: { value: c.score },
        },
      ])
    );
    const state = ctx.getState();
    const rows = buildExamMasteryMatrix({
      subjects: state.subjects,
      blueprint: state.examBlueprint,
      metricsByTopic: metrics,
      activeExamTags: state.examBlueprint?.activeExamTags || [],
    });
    const pct = (value: unknown) => (value == null ? 'sem dados' : `${value}%`);
    // Todas as disciplinas, da maior lacuna à menor; "Mostrar mais" é do montador de listas.
    const matrixHtml = rows.length
      ? `<div class="mastery-matrix"><div class="mastery-matrix-head"><span>Disciplina</span><span>Cobertura</span><span>Domínio</span><span>Retenção</span><span>Lacuna</span></div>${rows
          .sort((a: any, b: any) => (b.gap ?? -999) - (a.gap ?? -999))
          .map(
            (row: any) =>
              `<details><summary><strong>${ctx.escapeHtml(row.name)}</strong><span data-label="Cobertura">${pct(row.coverage)}</span><span data-label="Domínio">${pct(row.mastery)}</span><span data-label="Retenção">${pct(row.retention)}</span><span data-label="Lacuna">${row.gap == null ? 'sem dados' : (row.gap > 0 ? '-' : '') + Math.abs(row.gap) + ' pontos'}</span></summary>${row.topics
                .map((t: any) => {
                  const metric = topicExamMetricForActiveScope(t);
                  const meta = [
                    metric?.questionWeight != null ? metric.questionWeight + ' pt/questão' : null,
                    t.incidence?.level ? 'incidência ' + t.incidence.level.toLowerCase() : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  const stateLabels: Record<string, { label: string; tone: string }> = {
                    not_started: { label: 'Não iniciado', tone: 'status-badge--neutral' },
                    without_evidence: { label: 'Sem evidência', tone: 'status-badge--neutral' },
                    fragile: { label: 'Frágil', tone: 'status-badge--warn' },
                    on_target: { label: 'Na meta', tone: 'status-badge--ok' },
                  };
                  const stateInfo = stateLabels[t.state] || {
                    label: String(t.state || '—'),
                    tone: 'status-badge--neutral',
                  };
                  return `<div class="mastery-topic"><span>${ctx.escapeHtml(t.name)}${meta ? `<small>${ctx.escapeHtml(meta)} · estimativa por tópico</small>` : ''}</span><span data-label="Cobertura">${t.coverage}%</span><span data-label="Domínio">${t.mastery ?? '—'}%</span><span data-label="Retenção">${t.retention ?? '—'}%</span><span data-label="Estado"><span class="status-badge ${stateInfo.tone}">${ctx.escapeHtml(stateInfo.label)}</span></span></div>`;
                })
                .join('')}</details>`
          )
          .join('')}</div>`
      : '<div class="upcoming-empty">Cadastre disciplinas e tópicos para montar a matriz.</div>';
    mountPreact(h(HtmlFragment, { html: matrixHtml }), el);
  }

  function renderExamBlueprintConfig() {
    const container = ctx.document.getElementById('examBlueprintConfig');
    if (!container) return;
    const state = ctx.getState();
    renderExamBlueprintConfigView({
      container,
      blueprint: state.examBlueprint,
      subjects: ctx.activeSubjects(),
      escapeHtml: ctx.escapeHtml,
      escapeAttr: ctx.escapeAttr,
      formatDatePt: ctx.formatDatePt,
      EXAM_TAGS: ctx.EXAM_TAGS,
      EXAM_SOURCES: ctx.EXAM_SOURCES,
      globalAccuracyTarget: state.metas?.metaAprovacao,
      today: ctx.todayISO ? ctx.todayISO() : ctx.nowISO().slice(0, 10),
      planStartDate: ctx.planStartDate ? ctx.planStartDate() : null,
      outsideTopics: studiedTopicsOutsideScope({
        subjects: state.subjects,
        sessions: state.studySessions,
        questions: state.questoes,
        activeExamTags: state.examBlueprint?.activeExamTags || [],
      }),
      document: ctx.document,
    });
    renderExamProfilesPanel();
    renderExamExtraPhasesPanel();
    renderExamIntelligenceSection();
    renderExamMasteryMatrix();
  }

  function renderExamExtraPhasesPanel() {
    const mount = ctx.document.getElementById('examExtraPhasesMount');
    if (!mount) return;
    const state = ctx.getState();
    const phases = Array.isArray(state.examBlueprint?.extraPhases)
      ? state.examBlueprint.extraPhases
      : [];
    mountPreact(
      h(ExamExtraPhasesCard, {
        phases,
        onAddPhase: input => {
          const st = ctx.getState();
          const current = Array.isArray(st.examBlueprint?.extraPhases)
            ? st.examBlueprint.extraPhases
            : [];
          const next = [
            ...current,
            {
              id: `phase-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              kind: input.kind,
              title: input.title,
              date: input.date,
              ...(input.targetMark ? { targetMark: input.targetMark } : {}),
              completed: false,
            },
          ];
          st.examBlueprint.extraPhases = next;
          ctx.persistAndRender();
        },
        onTogglePhase: phaseId => {
          const st = ctx.getState();
          const current = Array.isArray(st.examBlueprint?.extraPhases)
            ? st.examBlueprint.extraPhases
            : [];
          st.examBlueprint.extraPhases = current.map((p: { id: string; completed: boolean }) =>
            p.id === phaseId ? { ...p, completed: !p.completed } : p
          );
          ctx.persistAndRender();
        },
        onRemovePhase: phaseId => {
          const st = ctx.getState();
          const current = Array.isArray(st.examBlueprint?.extraPhases)
            ? st.examBlueprint.extraPhases
            : [];
          st.examBlueprint.extraPhases = current.filter((p: { id: string }) => p.id !== phaseId);
          ctx.persistAndRender();
        },
      }),
      mount
    );
  }

  function updateExamClassificationReview() {
    const content = ctx.document.getElementById('examClassificationContent');
    if (!content) return;
    const state = ctx.getState();
    mountPreact(
      h(HtmlFragment, {
        html: renderExamClassificationReview({
          exams: state.exams,
          examQuestions: state.examQuestions,
          subjects: state.subjects,
          activeExamTags: state.examBlueprint?.activeExamTags || [],
          filter: examClassificationFilter,
          page: examClassificationPage,
        }),
      }),
      content
    );
  }

  function closeExamClassificationReview() {
    if (mountNode) {
      if (!classificationOpen) return;
      classificationOpen = false;
      renderClassificationModal();
    } else {
      const overlay = ctx.document.getElementById('examClassificationOverlay');
      overlay?.classList.remove('show');
    }
    (examClassificationPreviousFocus?.isConnected
      ? examClassificationPreviousFocus
      : ctx.document.getElementById('openExamClassificationReview')
    )?.focus();
    examClassificationPreviousFocus = null;
  }

  function applyUndatedExamDate() {
    const input = ctx.document.getElementById('examUndatedDateInput') as HTMLInputElement | null;
    const val = input?.value?.trim() || '';
    if (!val) {
      ctx.showToast('Informe a data prevista da prova.');
      return;
    }
    ctx.updateExamBlueprint?.('examDate', val);
  }

  /** Marca o tópico (ou todos os estudados, com '*') com os concursos ativos, trazendo o histórico para o edital. */
  function includeTopicInExam(topicId: string) {
    const state = ctx.getState();
    const active: string[] = state.examBlueprint?.activeExamTags || [];
    if (!active.length) return;
    const ids = new Set(
      topicId === '*'
        ? studiedTopicsOutsideScope({
            subjects: state.subjects,
            sessions: state.studySessions,
            questions: state.questoes,
            activeExamTags: active,
          }).map(row => row.topicId)
        : [topicId]
    );
    type ScopedTopic = { id: string; examTags?: string[] };
    const subjects: Array<{ topics?: ScopedTopic[] }> = state.subjects || [];
    const topics = subjects.flatMap(subject => subject.topics || []).filter(t => ids.has(t.id));
    const changed = topics.length;
    if (!changed) return;
    ctx.captureReadinessBeforeStrategy('Antes de trazer tópicos para o edital');
    topics.forEach(topic => {
      topic.examTags = [...new Set([...(topic.examTags || []), ...active])];
    });
    ctx.persistAndRender();
    ctx.showToast(
      changed === 1 ? 'Tópico trazido para o edital.' : `${changed} tópicos trazidos para o edital.`
    );
  }

  const today = () => (ctx.todayISO ? ctx.todayISO() : ctx.nowISO().slice(0, 10));

  function renderExamProfilesPanel() {
    const mount = ctx.document.getElementById('examProfilesMount');
    if (!mount) return;
    const state = ctx.getState();
    mountPreact(
      h(ExamProfilesPanel, {
        profiles: state.examProfiles || [],
        focusId: state.examFocusId ?? null,
        today: today(),
        subjects: ctx.activeSubjects().map((s: { id: string; name: string }) => ({
          id: s.id,
          name: s.name,
        })),
        scopedProfileIds: scopedProfileIds(state.subjects),
        onAdd: addExamProfile,
        onEdit: editExamProfile,
        onArchive: archiveExamProfile,
        onDelete: deleteExamProfile,
        manualFocus: Boolean(state.examFocusOverride),
        onFocus: setExamFocus,
      }),
      mount
    );
  }

  /** Toda alteração de prova passa por aqui: o plano confirmado não muda, só as prioridades. */
  function commitExamProfile(change: (state: any) => void, done: string, added = false) {
    ctx.getProgressiveLists?.()?.reset?.();
    ctx.resetRecordListLimits();
    ctx.captureReadinessBeforeStrategy('Antes de alterar as provas');
    const state = ctx.getState();
    change(state);
    ctx.invalidatePlanPreview();
    ctx.persistAndRender();
    ctx.showToast(
      examChangeToast(done, hasConfirmedPlanThisWeek(state.studyPlans, today()), added)
    );
  }

  function profileFields(draft: ExamProfileDraft) {
    return {
      name: draft.name,
      examDate: draft.examDate || null,
      preEdital: draft.preEdital,
      banca: draft.banca.trim() || null,
      interest: draft.interest,
    };
  }

  function addExamProfile(draft: ExamProfileDraft) {
    const activeExams = (ctx.getState().examProfiles || []).filter(
      (profile: ExamProfile) => profile.status === 'ativa'
    ).length;
    if (!guardEntitlementLimit({ kind: 'exam', currentCount: activeExams }).allowed) return;
    const subjectIds = new Set(draft.subjectIds || []);
    commitExamProfile(
      state => {
        const profile = draftExamProfile(state, {
          id: ctx.idGenerator('exam'),
          ...profileFields(draft),
          // Nenhuma disciplina marcada: a prova vale para todo o conteúdo.
          ...(subjectIds.size ? {} : { allContent: true }),
        });
        type TaggedTopic = { examTags?: string[] };
        for (const subject of (state.subjects || []) as Array<{
          id: string;
          topics?: TaggedTopic[];
        }>) {
          if (!subjectIds.has(subject.id)) continue;
          for (const topic of subject.topics || [])
            topic.examTags = [...new Set([...(topic.examTags || []), profile.id])];
        }
        upsertExamProfile(state, profile, today());
      },
      'Prova salva.',
      true
    );
  }

  function editExamProfile(id: string, draft: ExamProfileDraft) {
    const current = (ctx.getState().examProfiles || []).find((p: ExamProfile) => p.id === id);
    if (!current) return;
    const { allContent: _all, ...rest } = current as ExamProfile;
    commitExamProfile(
      state =>
        upsertExamProfile(
          state,
          { ...rest, ...profileFields(draft), ...(draft.allContent ? { allContent: true } : {}) },
          today()
        ),
      'Prova salva.'
    );
  }

  /** Arquivar é reversível: a prova volta como ativa e o sync acerta o status pela data. */
  function archiveExamProfile(id: string) {
    const current = (ctx.getState().examProfiles || []).find((p: ExamProfile) => p.id === id);
    if (!current) return;
    const archived = current.status === 'arquivada';
    commitExamProfile(
      state =>
        upsertExamProfile(state, { ...current, status: archived ? 'ativa' : 'arquivada' }, today()),
      archived ? 'Prova desarquivada.' : 'Prova arquivada.'
    );
  }

  /** id = prova escolhida; null devolve o foco ao automático. */
  function setExamFocus(id: string | null) {
    commitExamProfile(
      state => setExamFocusOverride(state, id, today()),
      id ? 'Prova posta em foco.' : 'Foco automático.'
    );
  }

  function deleteExamProfile(id: string) {
    const profiles: ExamProfile[] = ctx.getState().examProfiles || [];
    const current = profiles.find(p => p.id === id);
    // A única prova não sai: sem perfis o sync para e o foco ficaria na prova excluída.
    if (!current || profiles.length <= 1) return;
    ctx.showConfirm?.(
      `A prova ${current.name} sai da lista. Tópicos, sessões e simulados continuam.`,
      () => commitExamProfile(state => removeExamProfile(state, id, today()), 'Prova excluída.'),
      undefined,
      { title: 'Excluir prova?', confirmLabel: 'Excluir' }
    );
  }

  function bindEvents() {
    const historicalMatrix = ctx.document.getElementById('examHistoricalMatrix');
    historicalMatrix?.addEventListener('change', event => {
      const key = (event.target as HTMLElement)?.dataset?.examMatrixFilter;
      if (!['scope', 'board', 'year', 'role', 'subject', 'sort'].includes(key!)) return;
      examMatrixFilters[key!] = (event.target as HTMLInputElement).value;
      if (key === 'scope') {
        examMatrixFilters.board = 'all';
        examMatrixFilters.year = 'all';
        examMatrixFilters.role = 'all';
      }
      selectedExamMatrixTopicId = null;
      renderHistoricalExamMatrix();
    });

    historicalMatrix?.addEventListener('input', event => {
      if (!(event.target as HTMLElement).matches('[data-exam-matrix-search]')) return;
      examMatrixFilters.search = (event.target as HTMLInputElement).value;
      const start = (event.target as HTMLInputElement).selectionStart;
      renderHistoricalExamMatrix();
      const search = ctx.document.querySelector<HTMLInputElement>(
        '#examHistoricalMatrix [data-exam-matrix-search]'
      );
      search?.focus();
      if (start != null) search?.setSelectionRange(start, start);
    });

    historicalMatrix?.addEventListener('click', event => {
      const closeDetail = (event.target as HTMLElement)?.closest?.<HTMLElement>(
        '[data-exam-matrix-close-detail]'
      );
      if (closeDetail) {
        const prevId = selectedExamMatrixTopicId;
        selectedExamMatrixTopicId = null;
        renderHistoricalExamMatrix();
        if (prevId) {
          ctx.document
            .querySelector<HTMLElement>(
              `#examHistoricalMatrix [data-exam-matrix-topic="${prevId}"]`
            )
            ?.focus();
        }
        return;
      }
      const reset = (event.target as HTMLElement)?.closest?.<HTMLElement>(
        '[data-exam-matrix-reset]'
      );
      if (reset) {
        examMatrixFilters.scope = 'active';
        examMatrixFilters.board = 'all';
        examMatrixFilters.year = 'all';
        examMatrixFilters.role = 'all';
        examMatrixFilters.subject = 'all';
        examMatrixFilters.search = '';
        examMatrixFilters.sort = examMatrixFilters.mode === 'priorities' ? 'gap' : 'incidence';
        renderHistoricalExamMatrix();
        return;
      }
      const mode = (event.target as HTMLElement)?.closest?.<HTMLElement>('[data-exam-matrix-mode]');
      if (mode) {
        examMatrixFilters.mode = mode.dataset.examMatrixMode;
        examMatrixFilters.sort = examMatrixFilters.mode === 'priorities' ? 'gap' : 'incidence';
        renderHistoricalExamMatrix();
        ctx.document
          .querySelector<HTMLElement>(
            `#examHistoricalMatrix [data-exam-matrix-mode="${examMatrixFilters.mode}"]`
          )
          ?.focus();
        return;
      }
      const button = (event.target as HTMLElement)?.closest?.<HTMLElement>(
        '[data-exam-matrix-topic]'
      );
      if (!button) return;
      selectedExamMatrixTopicId = button.dataset.examMatrixTopic || null;
      renderHistoricalExamMatrix();
      ctx.document
        .querySelector('#examHistoricalMatrix .exam-matrix-detail')
        ?.scrollIntoView?.({ block: 'nearest' });
    });

    ctx.document.getElementById('examConfigurationAudit')?.addEventListener('click', event => {
      const topic = (event.target as HTMLElement).closest<HTMLElement>('[data-audit-topic]');
      if (!topic) return;
      selectedExamMatrixTopicId = topic.dataset.auditTopic || null;
      examMatrixFilters.scope = 'active';
      examMatrixFilters.board = 'all';
      examMatrixFilters.year = 'all';
      examMatrixFilters.role = 'all';
      renderHistoricalExamMatrix();
      ctx.document
        .querySelector('#examHistoricalMatrix .exam-matrix-detail')
        ?.scrollIntoView?.({ block: 'nearest' });
    });

    if (mountNode) {
      renderClassificationModal();
    }
    const overlay = ctx.document.getElementById('examClassificationOverlay');
    ctx.document.getElementById('examDataQuality')?.addEventListener('click', event => {
      if (!(event.target as HTMLElement).closest('#openExamClassificationReview')) return;
      examClassificationPreviousFocus = ctx.document.activeElement as HTMLElement;
      examClassificationFilter = 'all';
      examClassificationPage = 0;
      if (mountNode) {
        classificationOpen = true;
        renderClassificationModal();
      } else {
        overlay?.classList.add('show');
      }
      updateExamClassificationReview();
      ctx.document.getElementById('examClassificationFilter')?.focus();
    });

    if (!mountNode) {
      ctx.document
        .getElementById('examClassificationClose')
        ?.addEventListener('click', closeExamClassificationReview);
    }

    overlay?.addEventListener('focusin', event => {
      const select = (event.target as HTMLElement | null)?.closest<HTMLSelectElement>(
        'select[data-review-topic]'
      );
      if (!select || select.dataset.reviewPopulated === 'true') return;
      const state = ctx.getState();
      const exam = (state.exams || []).find((item: any) => item.id === select.dataset.examId);
      const currentVal = select.value;
      const tags = exam?.examTags || [];
      const fragment = ctx.document.createDocumentFragment();
      const blank = ctx.document.createElement('option');
      blank.value = '';
      blank.textContent = 'Escolha um tópico';
      fragment.appendChild(blank);
      for (const subject of state.subjects || []) {
        if (subject.archived) continue;
        for (const topic of subject.topics || []) {
          if (topic.archived || !isTopicInExamScope(topic, tags)) continue;
          const opt = ctx.document.createElement('option');
          opt.value = topic.id;
          opt.textContent = `${subject.name} → ${topic.name}`;
          if (topic.id === currentVal) opt.selected = true;
          fragment.appendChild(opt);
        }
      }
      select.replaceChildren(fragment);
      select.value = currentVal;
      select.dataset.reviewPopulated = 'true';
    });

    overlay?.addEventListener('click', event => {
      if (!mountNode && event.target === overlay) {
        closeExamClassificationReview();
        return;
      }
      const pageButton = (event.target as HTMLElement).closest<HTMLElement>('[data-review-page]');
      if (pageButton) {
        examClassificationPage = Number(pageButton.dataset.reviewPage) || 0;
        updateExamClassificationReview();
        ctx.document.getElementById('examClassificationFilter')?.focus();
        return;
      }
      const button = (event.target as HTMLElement).closest('[data-review-save]');
      if (!button) return;
      const row = button.closest<HTMLElement>('[data-review-exam]');
      const topicId = row?.querySelector<HTMLInputElement>('[data-review-topic]')?.value;
      const confidence = Number(
        row?.querySelector<HTMLInputElement>('[data-review-confidence]')?.value
      );
      const state = ctx.getState();
      try {
        const result = reviewExamClassification(state, {
          examId: row?.dataset.reviewExam,
          questionNumber: Number(row?.dataset.reviewNumber),
          topicId,
          confidence,
          now: ctx.nowISO(),
          idGenerator: ctx.idGenerator,
        });
        state.exams = result.exams;
        state.examQuestions = result.examQuestions;
        ctx.invalidatePlanPreview();
        ctx.persistAndRender();
        updateExamClassificationReview();
        ctx.document.getElementById('examClassificationFilter')?.focus();
        ctx.showToast(
          'Classificação atualizada. Próximas recomendações usarão a evidência corrigida.'
        );
      } catch (error: any) {
        ctx.showToast(error.message || 'Não foi possível revisar a classificação.');
      }
    });

    overlay?.addEventListener('change', event => {
      if ((event.target as HTMLElement).id === 'examClassificationFilter') {
        examClassificationFilter = (event.target as HTMLInputElement).value;
        examClassificationPage = 0;
        updateExamClassificationReview();
        ctx.document.getElementById('examClassificationFilter')?.focus();
      }
    });

    if (!mountNode) {
      overlay?.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeExamClassificationReview();
        }
      });
    }

    const examDateInput = ctx.document.getElementById('examDateInput') as HTMLInputElement | null;
    const examDateEditBtn = ctx.document.getElementById(
      'examDateEditBtn'
    ) as HTMLButtonElement | null;
    const examDateEditorWrap = ctx.document.getElementById(
      'examDateEditorWrap'
    ) as HTMLElement | null;
    const examDateConfirmBtn = ctx.document.getElementById(
      'examDateConfirmBtn'
    ) as HTMLButtonElement | null;
    const examDateCancelBtn = ctx.document.getElementById(
      'examDateCancelBtn'
    ) as HTMLButtonElement | null;
    const examDateDisplay = ctx.document.getElementById('examDateDisplay') as HTMLElement | null;

    const closeExamDateEditor = (restoreFocus = false) => {
      if (examDateEditorWrap) examDateEditorWrap.hidden = true;
      if (examDateEditBtn) {
        examDateEditBtn.hidden = false;
        examDateEditBtn.setAttribute('aria-expanded', 'false');
      }
      if (examDateDisplay) examDateDisplay.hidden = false;
      if (restoreFocus) examDateEditBtn?.focus();
    };

    const commitExamDate = () => {
      if (!examDateInput) return;
      ctx.updateExamBlueprint?.('examDate', examDateInput.value);
      closeExamDateEditor(true);
    };

    examDateEditBtn?.addEventListener('click', () => {
      if (!examDateEditorWrap) return;
      const currentVal = ctx.getState?.()?.examDate || '';
      if (examDateInput) examDateInput.value = currentVal;
      examDateEditorWrap.hidden = false;
      examDateEditBtn.hidden = true;
      examDateEditBtn.setAttribute('aria-expanded', 'true');
      if (examDateDisplay) examDateDisplay.hidden = true;
      examDateInput?.focus();
    });

    examDateConfirmBtn?.addEventListener('click', commitExamDate);
    examDateCancelBtn?.addEventListener('click', () => {
      if (examDateInput) examDateInput.value = ctx.getState?.()?.examDate || '';
      closeExamDateEditor(true);
    });
    examDateInput?.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commitExamDate();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (examDateInput) examDateInput.value = ctx.getState?.()?.examDate || '';
        closeExamDateEditor(true);
      }
    });
  }

  return {
    renderHistoricalExamMatrix,
    renderExamIntelligenceSection,
    renderExamMasteryMatrix,
    renderExamBlueprintConfig,
    updateExamClassificationReview,
    closeExamClassificationReview,
    applyUndatedExamDate,
    addExamProfile,
    editExamProfile,
    archiveExamProfile,
    deleteExamProfile,
    setExamFocus,
    includeTopicInExam,
    bindEvents,
    getFilters: () => ({ ...examMatrixFilters }),
    // Linhas com os filtros padrão (concurso ativo), para a Visão geral; não altera os filtros da tela.
    currentRows: () =>
      buildCurrentModel({
        scope: 'active',
        board: 'all',
        year: 'all',
        role: 'all',
        subject: 'all',
        search: '',
        sort: 'incidence',
        mode: 'quadrants',
      }).rows,
    getSelectedTopicId: () => selectedExamMatrixTopicId,
  };
}
