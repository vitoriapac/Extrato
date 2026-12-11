import {
  HOURS_HANDOFF_PARAM,
  HOURS_HANDOFF_STORAGE_KEY,
  parseHoursHandoff,
  type HoursHandoff,
} from '../domain/tools/hours-handoff.js';
import {
  EXAM_WEIGHT_HANDOFF_PARAM,
  EXAM_WEIGHT_HANDOFF_STORAGE_KEY,
  QUESTION_GOAL_HANDOFF_PARAM,
  QUESTION_GOAL_HANDOFF_STORAGE_KEY,
  SM2_HANDOFF_PARAM,
  SM2_HANDOFF_STORAGE_KEY,
  parseExamWeightHandoff,
  parseQuestionGoalHandoff,
  parseSm2Handoff,
  type ExamWeightHandoff,
  type QuestionGoalHandoff,
  type Sm2Handoff,
} from '../domain/tools/tool-handoffs.js';

export interface BaseToolHandoffDeps {
  location: { search: string; pathname: string; hash: string };
  history: { state: unknown; replaceState: (data: unknown, unused: string, url: string) => void };
  localStorage: { getItem: (k: string) => string | null; removeItem: (k: string) => void };
  document: { dispatchEvent: (event: Event) => boolean };
  isDemoMode: boolean;
  showToast: (message: string) => void;
  nowMs?: number;
}

export interface ConsumeHoursHandoffDeps extends BaseToolHandoffDeps {
  onLoadDraft: (handoff: HoursHandoff) => void;
}

export interface ConsumeAllToolHandoffDeps extends BaseToolHandoffDeps {
  onLoadHoursDraft: (handoff: HoursHandoff) => void;
  onLoadQuestionGoalDraft?: (handoff: QuestionGoalHandoff) => void;
  onLoadExamWeightsDraft?: (handoff: ExamWeightHandoff) => void;
  onLoadSm2Preview?: (handoff: Sm2Handoff) => void;
}

function consumeStoredToolPayload<T>(
  deps: BaseToolHandoffDeps,
  options: {
    param: string;
    storageKey: string;
    featureKey: string;
    demoMessage: string;
    missingMessage: string;
    parse: (raw: string | null, nowMs: number) => T | null;
    onValid: (payload: T) => void;
  }
): boolean {
  const params = new URLSearchParams(deps.location.search);
  if (params.get(options.param) !== '1') return false;
  params.delete(options.param);
  const query = params.toString();
  deps.history.replaceState(
    deps.history.state,
    '',
    deps.location.pathname + (query ? `?${query}` : '') + deps.location.hash
  );

  let raw: string | null = null;
  try {
    raw = deps.localStorage.getItem(options.storageKey);
    deps.localStorage.removeItem(options.storageKey);
  } catch {
    raw = null;
  }

  const parsed = options.parse(raw, deps.nowMs ?? Date.now());
  deps.document.dispatchEvent(
    new CustomEvent('extrato:telemetry', {
      detail: {
        event: 'landing_cta_click',
        properties: { featureKey: options.featureKey, found: Boolean(parsed) },
      },
    })
  );

  if (deps.isDemoMode) {
    deps.showToast(options.demoMessage);
    return false;
  }
  if (!parsed) {
    deps.showToast(options.missingMessage);
    return false;
  }

  options.onValid(parsed);
  return true;
}

/**
 * Lê ?horas_calc=1 vindo de /ferramentas/horas-ate-a-prova, limpa URL e storage,
 * e abre apenas a prévia em memória sem alterar ou salvar o plano antes da confirmação.
 */
export function consumeHoursHandoffFromLocation(deps: ConsumeHoursHandoffDeps): boolean {
  return consumeStoredToolPayload(deps, {
    param: HOURS_HANDOFF_PARAM,
    storageKey: HOURS_HANDOFF_STORAGE_KEY,
    featureKey: 'tool_hours_handoff',
    demoMessage: 'Saia da demonstração para levar as horas calculadas ao seu plano.',
    missingMessage: 'Não encontramos o cálculo da ferramenta. Calcule de novo em Ferramentas.',
    parse: parseHoursHandoff,
    onValid: deps.onLoadDraft,
  });
}

/**
 * Consome qualquer parâmetro de handoff vindo de /ferramentas/* sem mutar o estado antes da confirmação.
 */
export function consumeAnyFreeToolHandoffFromLocation(deps: ConsumeAllToolHandoffDeps): boolean {
  if (
    consumeHoursHandoffFromLocation({
      ...deps,
      onLoadDraft: deps.onLoadHoursDraft,
    })
  ) {
    return true;
  }
  if (
    deps.onLoadQuestionGoalDraft &&
    consumeStoredToolPayload(deps, {
      param: QUESTION_GOAL_HANDOFF_PARAM,
      storageKey: QUESTION_GOAL_HANDOFF_STORAGE_KEY,
      featureKey: 'tool_qgoal_handoff',
      demoMessage: 'Saia da demonstração para aplicar a meta de questões ao seu plano.',
      missingMessage: 'Não encontramos a meta de questões. Calcule novamente em Ferramentas.',
      parse: parseQuestionGoalHandoff,
      onValid: deps.onLoadQuestionGoalDraft,
    })
  ) {
    return true;
  }
  if (
    deps.onLoadExamWeightsDraft &&
    consumeStoredToolPayload(deps, {
      param: EXAM_WEIGHT_HANDOFF_PARAM,
      storageKey: EXAM_WEIGHT_HANDOFF_STORAGE_KEY,
      featureKey: 'tool_weights_handoff',
      demoMessage: 'Saia da demonstração para importar os pesos simulados no seu plano.',
      missingMessage:
        'Não encontramos os pesos simulados. Abra novamente a calculadora em Ferramentas.',
      parse: parseExamWeightHandoff,
      onValid: deps.onLoadExamWeightsDraft,
    })
  ) {
    return true;
  }
  if (
    deps.onLoadSm2Preview &&
    consumeStoredToolPayload(deps, {
      param: SM2_HANDOFF_PARAM,
      storageKey: SM2_HANDOFF_STORAGE_KEY,
      featureKey: 'tool_sm2_handoff',
      demoMessage: 'Saia da demonstração para usar a fila de revisões SM-2 com seus estudos.',
      missingMessage: 'Simulação SM-2 expirada; configure suas matérias e revisões em Hoje.',
      parse: parseSm2Handoff,
      onValid: deps.onLoadSm2Preview,
    })
  ) {
    return true;
  }
  return false;
}
