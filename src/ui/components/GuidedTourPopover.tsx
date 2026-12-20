import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { GuidedTourStep } from '../../domain/onboarding/guided-tour-steps.js';
import { Card } from '../primitives/card.js';
import { Button } from '../primitives/button.js';
import { Badge } from '../primitives/badge.js';
import { Icon } from '../primitives/icon.js';

export interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface GuidedTourPopoverProps {
  step: GuidedTourStep;
  currentIndex: number;
  totalSteps: number;
  isFirst: boolean;
  isLast: boolean;
  positionStyle?: Record<string, string>;
  targetRect?: SpotlightRect | null;
  showWarmupCta?: boolean;
  onNext?: () => void;
  onPrev?: () => void;
  onClose?: () => void;
  onWarmupAction?: () => void;
}

export function GuidedTourPopover({
  step,
  currentIndex,
  totalSteps,
  isFirst,
  isLast,
  positionStyle = {},
  targetRect = null,
  showWarmupCta = false,
  onNext,
  onPrev,
  onClose,
  onWarmupAction,
}: GuidedTourPopoverProps): JSX.Element {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-focus no botão de próxima ação do tour
    const timer = setTimeout(() => {
      const nextBtn = popoverRef.current?.querySelector<HTMLElement>(
        '[data-guided-tour-next="true"]'
      );
      nextBtn?.focus();
    }, 50);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        const popover = popoverRef.current;
        if (!popover) return;
        const focusable = popover.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentIndex]);

  return (
    <div
      id="guidedTourOverlay"
      className="guided-tour-overlay fixed inset-0 z-[200] pointer-events-none"
      role="region"
      aria-label="Tour guiado pelo aplicativo"
    >
      {/* Dimmed backdrop with spotlight cutout around the target element */}
      <svg
        className="guided-tour-backdrop absolute inset-0 w-full h-full pointer-events-auto"
        width="100%"
        height="100%"
        onClick={onClose}
        aria-hidden="true"
      >
        <defs>
          <mask id="tour-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left - 6}
                y={targetRect.top - 6}
                width={targetRect.width + 12}
                height={targetRect.height + 12}
                rx="6"
                ry="6"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="var(--backdrop)"
          mask="url(#tour-spotlight-mask)"
        />
      </svg>

      <div
        ref={popoverRef}
        id="guidedTourPopover"
        className="guided-tour-popover pointer-events-auto absolute z-[205] max-w-[380px] w-[calc(100vw-24px)] transition-all duration-200"
        style={positionStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guidedTourTitle"
        aria-describedby="guidedTourMessage"
      >
        <Card
          variant="primary"
          className="shadow-xl border-2 border-highlight-strong rounded-default p-4 bg-brand text-on-brand"
        >
          <div className="flex flex-col gap-3">
            {/* Cabeçalho */}
            <div className="flex items-center justify-between gap-2">
              <Badge
                variant="warning"
                icon={false}
                className="text-xs font-semibold uppercase tracking-wide"
              >
                {step.badgeLabel || `${currentIndex + 1} de ${totalSteps}`}
              </Badge>
              <button
                type="button"
                className="inline-flex items-center justify-center min-w-9 min-h-9 max-md:min-w-11 max-md:min-h-11 pointer-coarse:min-w-11 pointer-coarse:min-h-11 p-1 rounded bg-transparent border-0 text-on-brand/80 hover:text-on-brand cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-on-header"
                onClick={onClose}
                aria-label="Fechar tour interativo"
                data-guided-tour-close="true"
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            {/* Conteúdo */}
            <h3 id="guidedTourTitle" className="text-base font-semibold text-on-brand m-0">
              {step.title}
            </h3>
            <p id="guidedTourMessage" className="text-xs text-on-brand/85 leading-relaxed m-0">
              {step.message}
            </p>

            {step.terms?.length ? (
              <dl className="guided-tour-terms m-0 grid gap-1.5 rounded border border-on-brand/20 p-2.5 text-xs leading-relaxed">
                {step.terms.map(([term, meaning]) => (
                  <div key={term}>
                    <dt className="inline font-semibold text-on-brand">{term}: </dt>
                    <dd className="inline m-0 text-on-brand/85">{meaning}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {showWarmupCta && onWarmupAction && (
              <div className="pt-1">
                <Button
                  variant="primary"
                  size="small"
                  onClick={onWarmupAction}
                  data-guided-tour-warmup="true"
                  className="guided-tour-warmup-btn w-full justify-center font-semibold"
                  iconLeft="timer"
                >
                  Iniciar 1ª atividade
                </Button>
              </div>
            )}

            {/* Controles de Navegação */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-on-brand/20 mt-1">
              <Button
                variant="ghost"
                size="small"
                onClick={onPrev}
                disabled={isFirst}
                className="guided-tour-prev-btn hover:bg-on-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-on-header"
                aria-label="Parada anterior"
              >
                <Icon name="arrow-left" size={14} class="shrink-0" />
                <span>Anterior</span>
              </Button>

              <div className="flex items-center gap-2" aria-hidden="true">
                {Array.from({ length: totalSteps }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`inline-block w-2 h-2 rounded-full transition-colors ${
                      idx === currentIndex ? 'bg-highlight' : 'bg-on-brand/30'
                    }`}
                  />
                ))}
              </div>

              <Button
                variant="primary"
                size="small"
                onClick={onNext}
                className="guided-tour-next-btn font-semibold border-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-on-header"
                data-guided-tour-next="true"
                aria-label={isLast ? 'Concluir tour guiado' : 'Próxima parada'}
                iconRight={isLast ? 'check' : 'arrow-right'}
              >
                {isLast ? 'Concluir' : 'Próximo'}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
