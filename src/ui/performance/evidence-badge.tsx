import type { JSX } from 'preact';
import { escapePresentationText } from '../components/presentation.js';
import { Tooltip } from '../primitives/tooltip.js';

/** Estados de evidência que o produto já calcula; o selo só os torna visíveis no cabeçalho do bloco. */
export type EvidenceState = 'small' | 'low' | 'insufficient';

export const EVIDENCE_LABELS: Record<EvidenceState, string> = {
  small: 'evidência baixa · amostra pequena',
  low: 'evidência baixa',
  insufficient: 'sem evidência',
};

export const PARTIAL_COVERAGE_LABEL = 'cobertura parcial';

export function renderEvidenceBadge(
  state: EvidenceState | null | undefined,
  title = '',
  customLabel = '',
  variant?: string
): string {
  if (!state) return '';
  const attr = title ? ` title="${escapePresentationText(title)}"` : '';
  const label = customLabel ? escapePresentationText(customLabel) : EVIDENCE_LABELS[state];
  const badgeVariant = variant || state;
  return `<span class="performance-evidence" data-evidence="${badgeVariant}"${attr}>${label}</span>`;
}

/** Versão declarativa Preact com Tooltip acessível quando há descrição detalhada. */
export function EvidenceBadge({
  state,
  title,
}: {
  state: EvidenceState | null | undefined;
  title?: string;
}): JSX.Element | null {
  if (!state) return null;
  const label = EVIDENCE_LABELS[state];
  if (!title) {
    return (
      <span class="performance-evidence" data-evidence={state}>
        {label}
      </span>
    );
  }
  return (
    <Tooltip content={title} placement="top" align="start">
      <button
        type="button"
        class="performance-evidence border-0 cursor-help appearance-none focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        data-evidence={state}
      >
        {label}
      </button>
    </Tooltip>
  );
}

/** Evidência por cobertura: quantas linhas têm amostra suficiente entre todas as linhas do bloco. */
export function coverageEvidence(measured: number, total: number): EvidenceState | null {
  if (!total) return null;
  if (!measured) return 'insufficient';
  return measured < total ? 'small' : null;
}

/** Evidência para comparação entre disciplinas: distingue maioria já coberta com bom volume de amostra realmente pequena. */
export function subjectComparisonEvidence(
  measured: number,
  total: number,
  questionCount: number
): { state: EvidenceState; label?: string; variant?: string } | null {
  if (!total) return null;
  if (!measured) return { state: 'insufficient' };
  if (measured >= total) return null;
  if (measured / total >= 0.7 && questionCount >= 100) {
    return { state: 'low', label: PARTIAL_COVERAGE_LABEL, variant: 'partial' };
  }
  return { state: 'small' };
}
