import { parseClozeSegments } from '../../../domain/notebook/cloze-parser.js';

export interface ClozeTextRendererProps {
  text: string;
  revealed: boolean;
  revealedIndices?: ReadonlySet<number>;
  onToggleBlank?: (index: number) => void;
  className?: string;
}

/**
 * Renderiza declarativamente textos com lacunas (`{{c1::termo}}`) sem `innerHTML`,
 * usando exclusivamente design tokens semânticos.
 */
export function ClozeTextRenderer({
  text,
  revealed,
  revealedIndices,
  onToggleBlank,
  className = 'text-base font-medium text-content-primary leading-relaxed whitespace-pre-wrap m-0',
}: ClozeTextRendererProps) {
  const segments = parseClozeSegments(text);

  return (
    <p class={className}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return <span key={`t-${idx}`}>{seg.text}</span>;
        }
        const isShown = revealed || Boolean(revealedIndices?.has(seg.index));
        if (isShown) {
          return (
            <strong
              key={`b-${seg.index}`}
              class="inline-block px-1.5 py-0.5 mx-0.5 rounded border border-green bg-green-bg text-green font-semibold"
            >
              {seg.answer}
            </strong>
          );
        }
        const placeholder = seg.hint ? `[${seg.hint}]` : '[...]';
        if (onToggleBlank) {
          return (
            <button
              key={`b-${seg.index}`}
              type="button"
              onClick={() => onToggleBlank(seg.index)}
              aria-label={`Revelar lacuna ${seg.index + 1}${seg.hint ? `: ${seg.hint}` : ''}`}
              class="inline-block px-2 py-0.5 mx-0.5 rounded border border-accent bg-info-bg text-brand-secondary font-mono text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              {placeholder}
            </button>
          );
        }
        return (
          <span
            key={`b-${seg.index}`}
            class="inline-block px-2 py-0.5 mx-0.5 rounded border border-accent bg-info-bg text-brand-secondary font-mono text-sm font-semibold"
          >
            {placeholder}
          </span>
        );
      })}
    </p>
  );
}
