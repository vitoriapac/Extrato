import {
  HOURS_HANDOFF_PARAM,
  HOURS_HANDOFF_STORAGE_KEY,
  parseHoursHandoff,
  type HoursHandoff,
} from '../domain/tools/hours-handoff.js';

export interface ConsumeHoursHandoffDeps {
  location: { search: string; pathname: string; hash: string };
  history: { state: unknown; replaceState: (data: unknown, unused: string, url: string) => void };
  localStorage: { getItem: (k: string) => string | null; removeItem: (k: string) => void };
  document: { dispatchEvent: (event: Event) => boolean };
  isDemoMode: boolean;
  showToast: (message: string) => void;
  onLoadDraft: (handoff: HoursHandoff) => void;
  nowMs?: number;
}

/**
 * Lê ?horas_calc=1 vindo de /ferramentas/horas-ate-a-prova, limpa URL e storage,
 * e abre apenas a prévia em memória sem alterar ou salvar o plano antes da confirmação.
 */
export function consumeHoursHandoffFromLocation(deps: ConsumeHoursHandoffDeps): boolean {
  const params = new URLSearchParams(deps.location.search);
  if (params.get(HOURS_HANDOFF_PARAM) !== '1') return false;
  params.delete(HOURS_HANDOFF_PARAM);
  const query = params.toString();
  deps.history.replaceState(
    deps.history.state,
    '',
    deps.location.pathname + (query ? `?${query}` : '') + deps.location.hash
  );

  let raw: string | null = null;
  try {
    raw = deps.localStorage.getItem(HOURS_HANDOFF_STORAGE_KEY);
    deps.localStorage.removeItem(HOURS_HANDOFF_STORAGE_KEY);
  } catch {
    raw = null;
  }

  const handoff = parseHoursHandoff(raw, deps.nowMs ?? Date.now());
  deps.document.dispatchEvent(
    new CustomEvent('extrato:telemetry', {
      detail: {
        event: 'landing_cta_click',
        properties: { featureKey: 'tool_hours_handoff', found: Boolean(handoff) },
      },
    })
  );

  if (deps.isDemoMode) {
    deps.showToast('Saia da demonstração para levar as horas calculadas ao seu plano.');
    return false;
  }
  if (!handoff) {
    deps.showToast('Não encontramos o cálculo da ferramenta. Calcule de novo em Ferramentas.');
    return false;
  }

  deps.onLoadDraft(handoff);
  return true;
}
