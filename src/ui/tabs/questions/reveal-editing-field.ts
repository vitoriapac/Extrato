import { scrollBehavior } from '../../accessibility.js';

/** Rola até a linha em edição e foca o campo indicado (ou o primeiro campo da linha). */
export function revealEditingField(
  doc: Document | undefined,
  fieldId: string | null,
  rowId?: string
): void {
  // Ids gerados pelo app (uid), sem aspas: dispensam CSS.escape, que não existe nos testes em Node.
  const field = ((fieldId ? doc?.getElementById?.(fieldId) : null) ||
    (rowId
      ? doc
          ?.querySelector?.(`tr.row-editing[data-id="${rowId}"]`)
          ?.querySelector?.('input, select, textarea')
      : null)) as HTMLElement | null;
  if (typeof field?.focus !== 'function') return;
  field.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() });
  field.focus({ preventScroll: true });
}
