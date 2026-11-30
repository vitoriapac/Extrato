import { startOfWeek } from '../../application/selectors/app-selectors.js';
import type { AppState } from '../../core/types.js';

export type UnlockMetric =
  | 'questions'
  | 'questionsWithBlueprint'
  | 'completedReviews'
  | 'sessionWeeks'
  | 'simulations'
  | 'weeklyCloses'
  | 'historicalExams';

export type AdvancedKey =
  | 'topicos-erros'
  | 'mapa-lacunas'
  | 'banca-ritmo'
  | 'matriz-edital'
  | 'retencao'
  | 'estudo-sessoes'
  | 'cronobiologia'
  | 'simulado-resumo'
  | 'replanejamento-simulado'
  | 'e-se'
  | 'retratos'
  | 'adaptacoes'
  | 'inteligencia-prova'
  | 'metas-avancadas'
  | 'execucao-estrategica';

export const UNLOCK_UNIT_LABELS: Record<UnlockMetric, string> = {
  questions: 'questões',
  questionsWithBlueprint: 'questões',
  completedReviews: 'revisões concluídas',
  sessionWeeks: 'semanas com sessões',
  simulations: 'simulados',
  weeklyCloses: 'fechamentos semanais',
  historicalExams: 'prova histórica registrada',
};

const rule = (label: string, metric: UnlockMetric, need: number) => ({ label, metric, need });

export const ADVANCED_UNLOCK_RULES: Readonly<
  Record<AdvancedKey, { label: string; metric: UnlockMetric; need: number }>
> = {
  'topicos-erros': rule('Análise por tópico e erros', 'questions', 50),
  'mapa-lacunas': rule('Mapa de lacunas', 'questions', 100),
  'banca-ritmo': rule('Banca, ritmo e refeitas', 'questions', 100),
  'matriz-edital': rule('Matriz Edital × Domínio', 'questionsWithBlueprint', 50),
  retencao: rule('Retenção por tópico', 'completedReviews', 10),
  'estudo-sessoes': rule('Estudo e sessões', 'sessionWeeks', 4),
  cronobiologia: rule('Horários do dia', 'sessionWeeks', 4),
  'metas-avancadas': rule('Meta de tópicos e simulados na semana', 'sessionWeeks', 4),
  'execucao-estrategica': rule('Execução das prioridades', 'sessionWeeks', 4),
  'simulado-resumo': rule('Resumo, diagnóstico e replanejamento', 'simulations', 1),
  'replanejamento-simulado': rule('Replanejamento pós-simulado', 'simulations', 3),
  'e-se': rule('Simulador de Cenários — E se?', 'simulations', 3),
  retratos: rule('Retratos e histórico de decisões', 'weeklyCloses', 2),
  adaptacoes: rule('Histórico de adaptações', 'weeklyCloses', 2),
  'inteligencia-prova': rule('Inteligência da prova', 'historicalExams', 1),
};

function measure(state: AppState): Record<UnlockMetric, number> {
  const questions = (state.questoes || []).reduce(
    (sum, item) => sum + Math.max(0, Number(item?.resolved) || 0),
    0
  );
  const weeks = new Set(
    (state.studySessions || []).map(s => (s?.date ? startOfWeek(s.date) : '')).filter(Boolean)
  );
  return {
    questions,
    questionsWithBlueprint: state.examBlueprint?.subjects?.length ? questions : 0,
    // reviewAgenda guarda só revisões espaçadas; tarefas do Calendário e simulados entram na fila unificada, não aqui.
    completedReviews: (state.reviewAgenda || []).filter(r => r?.status === 'Concluído').length,
    sessionWeeks: weeks.size,
    simulations: (state.simulados || []).length,
    weeklyCloses: (state.weeklyCloseSnapshots || []).length,
    historicalExams: (state.exams || []).length,
  };
}

export function evaluateAdvancedUnlocks(
  state: AppState
): Record<AdvancedKey, { unlocked: boolean; have: number; need: number; unitLabel: string }> {
  const have = measure(state);
  const out = {} as ReturnType<typeof evaluateAdvancedUnlocks>;
  for (const key of Object.keys(ADVANCED_UNLOCK_RULES) as AdvancedKey[]) {
    const { metric, need } = ADVANCED_UNLOCK_RULES[key];
    out[key] = {
      unlocked: have[metric] >= need,
      have: have[metric],
      need,
      unitLabel: need === 1 && metric === 'simulations' ? 'simulado' : UNLOCK_UNIT_LABELS[metric],
    };
  }
  return out;
}
