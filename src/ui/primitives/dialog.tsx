import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { Icon } from './icon.js';

export type DialogMaxWidth = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
export type DialogVariant = 'default' | 'saas';

export type DialogProps = Omit<JSX.IntrinsicElements['dialog'], 'title'> & {
  open: boolean;
  onClose: () => void;
  title?: string;
  titleId?: string;
  description?: string;
  descriptionId?: string;
  footer?: ComponentChildren;
  variant?: DialogVariant;
  headerLeading?: ComponentChildren;
  showHeader?: boolean;
  showCloseButton?: boolean;
  closeButtonId?: string;
  closeButtonAriaLabel?: string;
  maxWidth?: DialogMaxWidth;
  closeOnBackdropClick?: boolean;
  restoreFocusOnClose?: boolean;
  unstyled?: boolean;
  innerClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  className?: string;
  children?: ComponentChildren;
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
  'details > summary',
].join(',');

function getDialogFocusableElements(container: HTMLElement): HTMLElement[] {
  const hasLayout = typeof container.getClientRects === 'function' && container.getClientRects().length > 0;
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(el => {
    if (el.hidden) return false;
    if (el.closest?.('[hidden], [inert], [aria-hidden="true"]')) return false;
    if (el.style?.display === 'none') return false;
    if (hasLayout && typeof el.getClientRects === 'function' && el.getClientRects().length === 0) {
      return false;
    }
    return true;
  });
}

export function isBackdropClick(event: MouseEvent): boolean {
  const target = event.target;
  const currentTarget = event.currentTarget as HTMLElement | null;
  if (!target || !currentTarget || target !== currentTarget) return false;
  if (!event.clientX && !event.clientY) return true;
  if (typeof currentTarget.getBoundingClientRect !== 'function') return false;
  const rect = currentTarget.getBoundingClientRect();
  if (!rect.width && !rect.height) return true;
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Guarda quem tinha o foco já na renderização que abre o diálogo. O controlador
 * pode chamar showModal() antes do efeito do componente, e showModal() leva o
 * foco para dentro do diálogo; no efeito, a origem já se perdeu.
 */
export function captureFocusOnOpen(
  open: boolean,
  wasOpen: boolean,
  previousFocusRef: { current: HTMLElement | null }
): void {
  if (!open || wasOpen || previousFocusRef.current || typeof document === 'undefined') return;
  const active = document.activeElement as HTMLElement | null;
  if (active && active !== document.body && !active.closest?.('dialog[open]')) {
    previousFocusRef.current = active;
  }
}

/**
 * Devolve o foco a quem abriu o diálogo. Se ele sumiu (item de um menu que fechou),
 * o foco vai para o botão que controla esse menu (`aria-controls`).
 */
export function restoreFocusTo(target: HTMLElement): void {
  if (!target.isConnected) return;
  const isShown = (el: HTMLElement) =>
    typeof el.getClientRects !== 'function' || el.getClientRects().length > 0;
  if (isShown(target)) {
    target.focus();
    return;
  }
  for (let node = target.parentElement; node; node = node.parentElement) {
    if (!node.id) continue;
    const owner = node.ownerDocument?.querySelector<HTMLElement>(
      `[aria-controls~="${node.id}"]`
    );
    if (owner && isShown(owner)) {
      owner.focus();
      return;
    }
  }
  target.focus();
}

export function syncDialogOpen(
  doc: Document | null | undefined,
  id: string,
  isOpen: boolean
): void {
  const dialog = doc?.getElementById(id) as HTMLDialogElement | null | undefined;
  if (!dialog) return;
  if (isOpen) {
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
    return;
  }
  const hasOpenAttr = typeof dialog.hasAttribute === 'function' && dialog.hasAttribute('open');
  if (dialog.open || hasOpenAttr) {
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }
}

export function Dialog({
  open,
  onClose,
  title = '',
  titleId: customTitleId,
  description = '',
  descriptionId: customDescId,
  footer,
  variant = 'default',
  headerLeading,
  showHeader = true,
  showCloseButton = true,
  closeButtonId,
  closeButtonAriaLabel = 'Fechar',
  maxWidth = 'md',
  closeOnBackdropClick = true,
  restoreFocusOnClose = true,
  unstyled = false,
  innerClassName = '',
  bodyClassName = '',
  footerClassName = '',
  className = '',
  class: classProp = '',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  onCancel,
  onClick,
  onKeyDown,
  children,
  ...rest
}: DialogProps) {
  const generatedId = useId();
  const resolvedTitleId = customTitleId || `${generatedId}-title`;
  const resolvedDescId = customDescId || `${generatedId}-desc`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  captureFocusOnOpen(open, wasOpenRef.current, previousFocusRef);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof document === 'undefined') return;

    if (open) {
      if (
        !wasOpenRef.current &&
        document.activeElement &&
        document.activeElement !== document.body &&
        !dialog.contains(document.activeElement)
      ) {
        previousFocusRef.current = document.activeElement as HTMLElement;
      }
      wasOpenRef.current = true;
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
        const closeBtn = dialog.querySelector('.ui-dialog__close');
        if (closeBtn && document.activeElement === closeBtn) {
          dialog.focus({ preventScroll: true });
        }
      }
    } else if (wasOpenRef.current || dialog.open || dialog.hasAttribute?.('open')) {
      wasOpenRef.current = false;
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      } else if (dialog.hasAttribute?.('open')) {
        dialog.removeAttribute('open');
      }
      const targetToFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      const active = document.activeElement;
      const shouldRestore =
        restoreFocusOnClose &&
        (!active || active === document.body || dialog.contains(active));
      if (shouldRestore && targetToFocus && typeof targetToFocus.focus === 'function') {
        restoreFocusTo(targetToFocus);
        queueMicrotask(() => {
          const currentActive = document.activeElement;
          if (!currentActive || currentActive === document.body || currentActive === dialog) {
            restoreFocusTo(targetToFocus);
          }
        });
      }
    }
  }, [open, restoreFocusOnClose]);

  const sizeClass: Record<DialogMaxWidth, string> = {
    sm: 'ui-dialog--sm',
    md: 'ui-dialog--md',
    lg: 'ui-dialog--lg',
    xl: 'ui-dialog--xl',
    '2xl': 'ui-dialog--2xl',
    '3xl': 'ui-dialog--3xl',
    '4xl': 'ui-dialog--4xl',
  };

  const dialogClass = unstyled
    ? ['ui-dialog', 'ui-dialog--bare', classProp, className].filter(Boolean).join(' ')
    : [
        'ui-dialog',
        sizeClass[maxWidth] || sizeClass.md,
        variant === 'saas' ? 'ui-dialog--saas' : '',
        classProp,
        className,
      ]
        .filter(Boolean)
        .join(' ');

  const ssrOpenAttr = typeof document === 'undefined' && open ? true : undefined;
  const resolvedAriaLabelledBy =
    ariaLabelledBy ??
    (!ariaLabel && (customTitleId || (showHeader && title)) ? resolvedTitleId : undefined);
  const resolvedAriaDescribedBy =
    ariaDescribedBy ?? (description ? resolvedDescId : undefined);

  const handleCancel: NonNullable<JSX.IntrinsicElements['dialog']['onCancel']> = event => {
    event.preventDefault();
    onCancel?.(event);
    onClose();
  };

  const handleClick: NonNullable<JSX.IntrinsicElements['dialog']['onClick']> = event => {
    onClick?.(event);
    if (closeOnBackdropClick && !event.defaultPrevented && isBackdropClick(event)) {
      onClose();
    }
  };

  const handleKeyDown: NonNullable<JSX.IntrinsicElements['dialog']['onKeyDown']> = event => {
    onKeyDown?.(event);
    if (event.defaultPrevented || !open || event.key !== 'Tab') return;
    const dialog = dialogRef.current;
    if (!dialog || typeof document === 'undefined') return;
    const focusables = getDialogFocusableElements(dialog);
    if (!focusables.length) {
      event.preventDefault();
      dialog.focus?.();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const inside = Boolean(active && dialog.contains(active));
    if (event.shiftKey) {
      if (!inside || active === dialog || active === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (!inside || active === dialog || active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      open={ssrOpenAttr}
      aria-label={ariaLabel}
      aria-labelledby={resolvedAriaLabelledBy}
      aria-describedby={resolvedAriaDescribedBy}
      class={dialogClass}
      onCancel={handleCancel}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {unstyled ? (
        children
      ) : (
        <div class={['ui-dialog__inner', innerClassName].filter(Boolean).join(' ')}>
          {variant === 'saas' && <div class="h-1 w-full bg-highlight shrink-0" aria-hidden="true" />}
          {showHeader && (
            <header class="ui-dialog__header">
              <div class="min-w-0 flex items-center gap-3">
                {headerLeading && <div class="shrink-0">{headerLeading}</div>}
                <div class="min-w-0">
                  {title && (
                    <h3 id={resolvedTitleId} class="ui-dialog__title">
                      {title}
                    </h3>
                  )}
                  {description && (
                    <p id={resolvedDescId} class="ui-dialog__description">
                      {description}
                    </p>
                  )}
                </div>
              </div>
              {showCloseButton && (
                <button
                  id={closeButtonId}
                  type="button"
                  onClick={onClose}
                  aria-label={closeButtonAriaLabel}
                  class={
                    variant === 'saas'
                      ? 'ui-dialog__close inline-flex items-center justify-center rounded-full text-[var(--footer-text)] border border-white/25 bg-white/10 cursor-pointer transition-colors hover:bg-highlight/30 hover:border-highlight hover:text-[var(--footer-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight-strong'
                      : 'btn ui-btn btn-ghost ghost btn-small text-xs inline-flex items-center justify-center gap-2 font-medium font-body rounded cursor-pointer transition-colors border-transparent bg-transparent text-secondary hover:text-text hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ui-dialog__close'
                  }
                  onMouseDown={e => e.preventDefault()}
                >
                  <Icon name="x" size={16} />
                </button>
              )}
            </header>
          )}
          <div class={['ui-dialog__body', bodyClassName].filter(Boolean).join(' ')}>
            {children}
          </div>
          {footer && (
            <footer class={['ui-dialog__footer', footerClassName].filter(Boolean).join(' ')}>
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
