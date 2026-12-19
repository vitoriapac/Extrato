import type {
  CalendarActivityKind,
  CalendarRecurrenceRule,
  EssayKind,
  EssayScoringMode,
  TopicDifficulty,
  TopicStatus,
} from '../core/types.ts';

export const STORAGE_KEY = 'bb-premium-study-data';
export const BACKUP_KEY = STORAGE_KEY + '-automatic-backup';
export const BACKUP_INDEX_KEY = BACKUP_KEY + '-index';
export const AUTOMATIC_BACKUP_SLOTS = 5;
export const CURRENT_SCHEMA_VERSION = 42;
export const MAX_BACKUP_FILE_SIZE = 10 * 1024 * 1024;
export const DB_NAME = 'extrato-estudos-db';
export const DB_VERSION = 1;
export const STORE_NAME = 'app-state';
export const DEMO_STORAGE_KEY = 'bb-premium-study-demo';
export const MODE_STORAGE_KEY = 'bb-premium-mode';

export const STATUS_OPTIONS: TopicStatus[] = [
  'Não iniciado',
  'Em andamento',
  'Revisão',
  'Concluído',
];
export const REVIEW_OPTIONS: string[] = [
  '—',
  'Revisão rápida',
  'Revisão completa',
  'Questões',
  'Resumo/Mapa mental',
];
export const STATUS_CLASS: Record<TopicStatus, string> = {
  'Não iniciado': 'st-nao',
  'Em andamento': 'st-and',
  Revisão: 'st-rev',
  Concluído: 'st-con',
};
export const TIPO_AGENDA_OPTIONS: string[] = [
  'Revisão 24h',
  'Revisão 3 dias',
  'Revisão 7 dias',
  'Revisão 14 dias',
  'Revisão 15 dias',
  'Revisão 30 dias',
  // Gerados pelos intervalos longos e pela revisão pré-prova (domain/reviews.ts): sem eles, recarregar descartava o estado.
  'Revisão 60 dias',
  'Revisão 90 dias',
  'Revisão geral pré-prova',
  'Revisão livre',
];
export const DIFFICULTY_OPTIONS: TopicDifficulty[] = ['Fácil', 'Médio', 'Difícil'];
export const DIFFICULTY_WEIGHT: Record<TopicDifficulty, number> = {
  Fácil: 1,
  Médio: 2,
  Difícil: 3,
};
export const DIFFICULTY_CLASS: Record<TopicDifficulty, string> = {
  Fácil: 'diff-facil',
  Médio: 'diff-medio',
  Difícil: 'diff-dificil',
};

export const CALENDAR_ACTIVITY_KINDS: CalendarActivityKind[] = [
  'task',
  'mock_exam',
  'essay',
  'event',
  'manual_review',
];

export const CALENDAR_ACTIVITY_LABELS: Record<CalendarActivityKind, string> = {
  task: 'Tarefa',
  mock_exam: 'Simulado',
  essay: 'Redação',
  event: 'Evento',
  manual_review: 'Revisão',
};

export const ESSAY_STATUS_OPTIONS: Array<{ value: 'draft' | 'written' | 'graded'; label: string }> =
  [
    { value: 'draft', label: 'A fazer' },
    { value: 'written', label: 'Entregue / Aguardando nota' },
    { value: 'graded', label: 'Corrigida' },
  ];

export const ESSAY_KIND_OPTIONS: Array<{ value: EssayKind; label: string }> = [
  { value: 'redacao', label: 'Redação geral' },
  { value: 'questao_discursiva', label: 'Questão discursiva' },
  { value: 'estudo_caso', label: 'Estudo de caso' },
  { value: 'peca_tecnica', label: 'Peça técnica' },
];

export const ESSAY_SCORING_MODE_OPTIONS: Array<{ value: EssayScoringMode; label: string }> = [
  { value: 'padrao', label: 'Nota direta' },
  { value: 'cebraspe_linhas', label: 'Cebraspe (desconto por linha)' },
];

export const CALENDAR_RECURRENCE_OPTIONS: Array<{ value: CalendarRecurrenceRule; label: string }> =
  [
    { value: 'none', label: 'Sem recorrência' },
    { value: 'weekly', label: 'Toda semana' },
    { value: 'biweekly', label: 'A cada 15 dias' },
    { value: 'monthly', label: 'Todo mês' },
  ];
