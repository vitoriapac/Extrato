export interface ActionToastOptions {
  message: string;
  actionLabel: string;
  onAction: () => void;
  durationMs?: number;
  fallbackToast?: (message: string) => void;
}

export function showActionToastViaEvent(
  doc: Pick<Document, 'dispatchEvent'> | undefined | null,
  options: ActionToastOptions
): void {
  if (doc && typeof doc.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    doc.dispatchEvent(
      new CustomEvent('extrato:action-toast', {
        detail: {
          message: options.message,
          actionLabel: options.actionLabel,
          onAction: options.onAction,
          durationMs: options.durationMs,
        },
      })
    );
    return;
  }
  options.fallbackToast?.(options.message);
}
