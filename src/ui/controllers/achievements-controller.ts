import { createClock } from '../../core/clock.js';
import { h } from 'preact';
import { buildStrategicAchievements } from '../../application/achievements/build-strategic-achievements.js';
import { mountPreact } from '../preact-mount.js';
import { HtmlSlot } from '../components/HtmlSlot.js';
import { buildAchievementViewModel } from '../../application/achievements/build-achievement-view-model.js';
import { buildSessionAchievementNote } from '../../application/achievements/achievement-progress-note.js';
import { syncAchievementUnlocks } from '../../application/achievements/achievement-unlocks.js';
import { renderAchievementGroups } from '../renderers/achievement-renderer.js';
import { escapeHtml as defaultEscapeHtml } from '../../core/utils.js';

export interface AchievementsControllerOptions {
  document: Document;
  getState: () => any;
  allTopics: () => any[];
  activeSubjects: () => any[];
  subjectProgress: (subject: any) => number;
  computeStreak: (dates: Set<string>) => number;
  getActivityDates: () => Set<string>;
  intelligenceCandidates?: () => any[];
  escapeHtml?: (str: string) => string;
  /** Dia de hoje (YYYY-MM-DD); a sequência muda com a data. */
  todayISO?: () => string;
}

export const STRATEGIC_BADGES = [
  {
    id: 'strategist',
    icon: '◎',
    name: 'Estrategista',
    desc: 'Estudou 10 tópicos de alto impacto no concurso ativo.',
  },
  {
    id: 'criticalCoverage',
    icon: '▰',
    name: 'Cobertura crítica',
    desc: 'Alcançou domínio 70+ com evidência em todos os tópicos de alto impacto de uma disciplina (mínimo de dois).',
  },
  {
    id: 'mappedExam',
    icon: '▦',
    name: 'Prova mapeada',
    desc: 'Reuniu pelo menos quatro provas históricas completas no concurso ativo.',
  },
];

export const CONSISTENCY_BADGE_IDS = new Set([
  'firstSession',
  'streak3',
  'streak7',
  'streak14',
  'streak30',
  'hours10',
  'hours50',
  'hours100',
]);

export function createAchievementsController(options: AchievementsControllerOptions) {
  const {
    document,
    getState,
    allTopics,
    activeSubjects,
    subjectProgress,
    computeStreak,
    getActivityDates,
    intelligenceCandidates = () => [],
    todayISO = createClock().today,
  } = options;

  const escapeHtml = options.escapeHtml || defaultEscapeHtml;

  function getBadgesDefinitions(streakValue?: number) {
    const state = getState();
    let streakCache: number | undefined = streakValue;
    const streakNow = () => (streakCache ??= computeStreak(getActivityDates()));
    return [
      {
        id: 'firstSession',
        icon: 'player-play',
        name: 'Primeiros passos',
        desc: 'Primeira sessão concluída',
        check: () => (state.studySessions || []).length >= 1,
      },
      {
        id: 'streak3',
        icon: 'bolt',
        name: 'Ritmo iniciado',
        desc: '3 dias seguidos estudando',
        check: () => streakNow() >= 3,
      },
      {
        id: 'streak7',
        icon: 'flame',
        name: 'Uma semana de foco',
        desc: '7 dias seguidos estudando',
        check: () => streakNow() >= 7,
      },
      {
        id: 'streak14',
        icon: 'sparkles',
        name: 'Duas semanas de foco',
        desc: '14 dias seguidos estudando',
        check: () => streakNow() >= 14,
      },
      {
        id: 'streak30',
        icon: 'trophy',
        name: 'Mês de ferro',
        desc: '30 dias seguidos estudando',
        check: () => streakNow() >= 30,
      },
      {
        id: 'subject100',
        icon: 'target',
        name: 'Disciplina dominada',
        desc: 'Uma disciplina 100% concluída',
        check: () =>
          (state.subjects || []).some(
            (s: any) => (s.topics || []).length > 0 && subjectProgress(s) === 100
          ),
      },
      {
        id: 'allsubjects',
        icon: 'folders',
        name: 'Plano completo',
        desc: 'Todas as disciplinas 100%',
        check: () => {
          const active = activeSubjects();
          return (
            active.length > 0 &&
            active.every(
              (s: any) =>
                (s.topics || []).some((t: any) => !t.archived) && subjectProgress(s) === 100
            )
          );
        },
      },
      {
        id: 'topics10',
        icon: 'check',
        name: 'Dez tópicos',
        desc: '10 tópicos concluídos',
        check: () => allTopics().filter((t: any) => t.status === 'Concluído').length >= 10,
      },
      {
        id: 'topics50',
        icon: 'book',
        name: 'Cinquenta tópicos',
        desc: '50 tópicos concluídos',
        check: () => allTopics().filter((t: any) => t.status === 'Concluído').length >= 50,
      },
      {
        id: 'q100',
        icon: 'pencil',
        name: 'Cem questões',
        desc: '100 questões resolvidas',
        check: () =>
          (state.questoes || []).reduce(
            (sum: number, q: any) => sum + (Number(q.resolved) || 0),
            0
          ) >= 100,
      },
      {
        id: 'q500',
        icon: 'brain',
        name: 'Quinhentas questões',
        desc: '500 questões resolvidas',
        check: () =>
          (state.questoes || []).reduce(
            (sum: number, q: any) => sum + (Number(q.resolved) || 0),
            0
          ) >= 500,
      },
      {
        id: 'q1000',
        icon: '✦',
        name: 'Mil questões',
        desc: '1.000 questões resolvidas',
        check: () =>
          (state.questoes || []).reduce(
            (sum: number, q: any) => sum + (Number(q.resolved) || 0),
            0
          ) >= 1000,
      },
      {
        id: 'hours10',
        icon: '◷',
        name: 'Dez horas',
        desc: '10 horas de estudo registradas',
        check: () =>
          (state.studySessions || []).reduce(
            (sum: number, item: any) => sum + (Number(item.durationSeconds) || 0),
            0
          ) >= 36000,
      },
      {
        id: 'hours50',
        icon: '◷',
        name: 'Cinquenta horas',
        desc: '50 horas de estudo registradas',
        check: () =>
          (state.studySessions || []).reduce(
            (sum: number, item: any) => sum + (Number(item.durationSeconds) || 0),
            0
          ) >= 180000,
      },
      {
        id: 'hours100',
        icon: '◷',
        name: 'Cem horas',
        desc: '100 horas de estudo registradas',
        check: () =>
          (state.studySessions || []).reduce(
            (sum: number, item: any) => sum + (Number(item.durationSeconds) || 0),
            0
          ) >= 360000,
      },
      {
        id: 'sim1',
        icon: 'file-text',
        name: 'Primeiro simulado',
        desc: 'Completou o primeiro simulado',
        check: () => (state.simulados || []).length >= 1,
      },
      {
        id: 'sim5',
        icon: 'award',
        name: 'Cinco simulados',
        desc: 'Completou 5 simulados',
        check: () => (state.simulados || []).length >= 5,
      },
      {
        id: 'reviews25',
        icon: 'refresh',
        name: 'Revisor disciplinado',
        desc: '25 revisões concluídas',
        check: () =>
          (state.reviewAgenda || []).filter((item: any) => item.status === 'Concluído').length >=
          25,
      },
      {
        id: 'coverage50',
        icon: 'chart-bar',
        name: 'Edital em andamento',
        desc: '50% do conteúdo concluído',
        check: () => {
          const topics = allTopics();
          return (
            topics.length > 0 &&
            topics.filter((item: any) => item.status === 'Concluído').length / topics.length >= 0.5
          );
        },
      },
      {
        id: 'recommendation1',
        icon: 'circle-dot',
        name: 'Inteligência aplicada',
        desc: 'Primeira recomendação concluída',
        check: () => (state.recommendationFeedback || []).some((item: any) => item.completed),
      },
      {
        id: 'recommendationPositive',
        icon: 'star',
        name: 'Resultado após recomendação',
        desc: 'Resultado positivo medido depois de uma recomendação',
        check: () =>
          (state.recommendationFeedback || []).some(
            (item: any) => item.outcome?.state === 'positive'
          ),
      },
    ];
  }

  function computeAchievements() {
    const state = getState();
    const topics = allTopics();
    // A sequência vem do histórico de atividade inteiro: calculada uma vez por avaliação.
    const streak = computeStreak(getActivityDates());
    const activeTopics = topics.filter((item: any) => !item.archived);

    const progressByBadge: Record<string, { current: number; target: number; unit: string }> = {
      topics10: {
        current: activeTopics.filter((item: any) => item.status === 'Concluído').length,
        target: 10,
        unit: 'tópicos',
      },
      topics50: {
        current: activeTopics.filter((item: any) => item.status === 'Concluído').length,
        target: 50,
        unit: 'tópicos',
      },
      q100: {
        current: (state.questoes || []).reduce(
          (sum: number, item: any) => sum + (Number(item.resolved) || 0),
          0
        ),
        target: 100,
        unit: 'questões',
      },
      q500: {
        current: (state.questoes || []).reduce(
          (sum: number, item: any) => sum + (Number(item.resolved) || 0),
          0
        ),
        target: 500,
        unit: 'questões',
      },
      q1000: {
        current: (state.questoes || []).reduce(
          (sum: number, item: any) => sum + (Number(item.resolved) || 0),
          0
        ),
        target: 1000,
        unit: 'questões',
      },
      hours10: {
        current:
          (state.studySessions || []).reduce(
            (sum: number, item: any) => sum + (Number(item.durationSeconds) || 0),
            0
          ) / 3600,
        target: 10,
        unit: 'horas',
      },
      hours50: {
        current:
          (state.studySessions || []).reduce(
            (sum: number, item: any) => sum + (Number(item.durationSeconds) || 0),
            0
          ) / 3600,
        target: 50,
        unit: 'horas',
      },
      hours100: {
        current:
          (state.studySessions || []).reduce(
            (sum: number, item: any) => sum + (Number(item.durationSeconds) || 0),
            0
          ) / 3600,
        target: 100,
        unit: 'horas',
      },
      sim5: { current: (state.simulados || []).length, target: 5, unit: 'simulados' },
      reviews25: {
        current: (state.reviewAgenda || []).filter((item: any) => item.status === 'Concluído')
          .length,
        target: 25,
        unit: 'revisões',
      },
      coverage50: {
        current: activeTopics.length
          ? (activeTopics.filter((item: any) => item.status === 'Concluído').length /
              activeTopics.length) *
            100
          : 0,
        target: 50,
        unit: '% de conteúdo',
      },
      streak3: { current: streak, target: 3, unit: 'dias' },
      streak7: { current: streak, target: 7, unit: 'dias' },
      streak14: { current: streak, target: 14, unit: 'dias' },
      streak30: { current: streak, target: 30, unit: 'dias' },
    };

    const strategic = buildStrategicAchievements({
      candidates: intelligenceCandidates(),
      sessions: state.studySessions || [],
      exams: state.exams || [],
      activeExamTags: state.examBlueprint?.activeExamTags || [],
    });

    const badges = getBadgesDefinitions(streak);
    return [
      ...badges.map(item => {
        const progress = progressByBadge[item.id];
        return {
          ...item,
          category: CONSISTENCY_BADGE_IDS.has(item.id) ? 'consistency' : 'learning',
          unlocked: item.check(),
          progress: progress
            ? { ...progress, current: Math.min(progress.current, progress.target) }
            : null,
        };
      }),
      ...STRATEGIC_BADGES.map(item => ({
        ...item,
        category: 'strategy',
        ...(strategic as any)[item.id],
      })),
    ];
  }

  /**
   * Assinatura barata do que as conquistas leem. Enquanto ela não muda, a avaliação anterior vale.
   * shortcut: conquistas estratégicas também dependem de configuração de impacto dos tópicos, que não
   * entra aqui; elas se atualizam na próxima mudança de dados contada acima.
   */
  function stateSignature(): string {
    const state = getState();
    const sessions: any[] = state.studySessions || [];
    const questions: any[] = state.questoes || [];
    const simulations: any[] = state.simulados || [];
    const reviews: any[] = state.reviewAgenda || [];
    const feedback: any[] = state.recommendationFeedback || [];
    const topics = allTopics();
    const sum = (rows: any[], pick: (row: any) => number) =>
      rows.reduce((total, row) => total + pick(row), 0);
    return [
      todayISO(),
      sessions.length,
      sum(sessions, row => Number(row.durationSeconds) || 0),
      questions.length,
      sum(questions, row => Number(row.resolved) || 0),
      sum(questions, row => Number(row.correct) || 0),
      simulations.length,
      (state.exams || []).length,
      (state.topicHistory || []).length,
      topics.length,
      topics.filter((item: any) => item.status === 'Concluído').length,
      topics.filter((item: any) => item.archived).length,
      (state.subjects || []).filter((item: any) => item.archived).length,
      reviews.filter((item: any) => item.status === 'Concluído').length,
      feedback.length,
      feedback.filter((item: any) => item.completed).length,
      new Set([...sessions, ...questions, ...simulations].map((row: any) => row.date)).size,
      (state.examBlueprint?.activeExamTags || []).join(','),
    ].join('|');
  }

  let evaluationCache: { key: string; value: any[] } | null = null;
  function evaluateAchievements() {
    const key = stateSignature();
    if (evaluationCache?.key === key) return evaluationCache.value;
    const value = computeAchievements();
    evaluationCache = { key, value };
    return value;
  }

  function render(): void {
    const grid = document.getElementById('badgesGrid');
    // A galeria mora numa subaba de Hoje: escondida, não vale o cálculo; ao abrir, é desenhada.
    if (!grid || grid.closest('[hidden]')) return;
    const registry = getState().achievementUnlocks || {};
    const achievements = evaluateAchievements().map((item: any) => ({
      ...item,
      unlock: registry[item.id] || null,
    }));
    mountPreact(
      h(HtmlSlot, {
        html: renderAchievementGroups(buildAchievementViewModel(achievements), {
          escapeHtml,
        }),
      }),
      grid
    );
  }

  // Conquistas que mudam quando o edital muda de forma (arquivar disciplina ou tópico), sem estudo novo.
  const STRUCTURAL_BADGE_IDS = ['subject100', 'allsubjects', 'coverage50'];
  let lastCompletedTopics: number | null = null;

  /** Grava no estado as conquistas novas e devolve as desbloqueadas agora (vazio na primeira leitura). */
  function syncUnlocks(today: string) {
    const unlockedIds = evaluateAchievements()
      .filter((item: any) => item.unlocked)
      .map((item: any) => item.id as string);
    const completed = allTopics().filter(
      (item: any) => !item.archived && !item.subjectArchived && item.status === 'Concluído'
    ).length;
    const silentIds =
      lastCompletedTopics === null || completed > lastCompletedTopics ? [] : STRUCTURAL_BADGE_IDS;
    lastCompletedTopics = completed;
    return syncAchievementUnlocks(getState(), unlockedIds, today, silentIds);
  }

  /** Conquista a mostrar no resultado da sessão: desbloqueada agora ou a mais perto. */
  function sessionNote() {
    const state = getState();
    return buildSessionAchievementNote(
      evaluateAchievements(),
      state.achievementUnlocks,
      state.achievementsBaselined === true
    );
  }

  return {
    getBadgesDefinitions,
    sessionNote,
    evaluateAchievements,
    syncUnlocks,
    render,
  };
}
