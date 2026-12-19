import { buildGapMap } from '../../domain/analytics/gap-map.js';
import { buildTopicGapInputs } from '../analytics/build-topic-gap-inputs.js';

export interface WeeklyNotebookItem {
  topicId: string;
  subjectName: string;
  topicName: string;
  priority: number;
  severity: 'critical' | 'high' | 'medium';
  /** Impacto na prova (0–100); null quando a prova ainda não tem incidência para o tópico. */
  examImpact: number | null;
}

export interface WeeklyNotebook {
  banca: string | null;
  items: WeeklyNotebookItem[];
}

const LIMIT = 6;

/**
 * Tópicos para montar o caderno de questões da semana no banco que a pessoa já usa.
 * Mesma ordem do mapa de lacunas do fechamento semanal (lacuna de domínio × impacto na prova):
 * nada de uma segunda prioridade. Tópicos de gravidade baixa ou sem evidência ficam de fora.
 */
export function buildWeeklyNotebook(
  candidates: Array<Record<string, any>>,
  {
    banca = null,
    subjectName,
    topicName,
  }: {
    banca?: string | null;
    subjectName: (id: string) => string | null;
    topicName: (id: string) => string | null;
  }
): WeeklyNotebook {
  // Só tópicos com domínio medido: sem ele, o caderno listava tópico nunca estudado como "Alta".
  const rows = buildTopicGapInputs(candidates, { subjectName, topicName }).filter(
    row => row.mastery != null
  );
  const items = buildGapMap(rows, { limit: Number.MAX_SAFE_INTEGER })
    .items.filter(
      item =>
        item.priority != null &&
        (item.severity === 'critical' || item.severity === 'high' || item.severity === 'medium')
    )
    .slice(0, LIMIT)
    .map(item => ({
      topicId: String(item.topicId),
      subjectName: item.subjectName,
      topicName: item.name,
      priority: item.priority as number,
      severity: item.severity as WeeklyNotebookItem['severity'],
      examImpact: item.factors.examImpact,
    }));
  return { banca: banca?.trim() || null, items };
}

/** Texto para colar no filtro do banco de questões ou numa anotação. */
export function formatWeeklyNotebook(notebook: WeeklyNotebook): string {
  return [
    `Caderno da semana${notebook.banca ? ` · banca ${notebook.banca}` : ''}`,
    ...notebook.items.map((item, i) => `${i + 1}. ${item.subjectName} — ${item.topicName}`),
  ].join('\n');
}
