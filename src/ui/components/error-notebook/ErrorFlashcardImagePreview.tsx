import { useEffect, useState } from 'preact/hooks';
import type { ImageOcclusionMask } from '../../../core/types.js';

export interface ErrorFlashcardImagePreviewProps {
  imageId?: string | null;
  onLoadCardImage?: (imageId: string) => Promise<Blob | null>;
  alt?: string;
  className?: string;
  masks?: ImageOcclusionMask[];
  masksRevealed?: boolean;
  revealedMaskIds?: ReadonlySet<string>;
  onToggleMask?: (maskId: string) => void;
}

/**
 * Carrega e exibe de forma segura a imagem armazenada no IndexedDB via ObjectURL,
 * garantindo revogação ao desmontar ou trocar de cartão e aplicando máscaras SVG de oclusão.
 */
export function ErrorFlashcardImagePreview({
  imageId,
  onLoadCardImage,
  alt = 'Imagem anexada da questão',
  className = 'max-w-full max-h-72 object-contain rounded-default border border-border-default bg-surface-subtle',
  masks,
  masksRevealed = true,
  revealedMaskIds,
  onToggleMask,
}: ErrorFlashcardImagePreviewProps) {
  const [objectUrl, setObjectUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    if (!imageId || !onLoadCardImage || typeof URL === 'undefined') {
      setObjectUrl('');
      return;
    }

    onLoadCardImage(imageId)
      .then(blob => {
        if (!active || !blob || typeof URL.createObjectURL !== 'function') return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setObjectUrl('');
      });

    return () => {
      active = false;
      if (createdUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [imageId, onLoadCardImage]);

  if (!imageId || !objectUrl) return null;

  if (!masks || masks.length === 0) {
    return <img src={objectUrl} alt={alt} class={className} />;
  }

  return (
    <div class="relative inline-block max-w-full rounded-default overflow-hidden">
      <img src={objectUrl} alt={alt} class={className} />
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        class="absolute inset-0 w-full h-full"
        aria-label="Camada de oclusão de imagem"
      >
        {masks.map((mask, index) => {
          const isOpen = masksRevealed || Boolean(revealedMaskIds?.has(mask.id));
          return (
            <rect
              key={mask.id}
              x={mask.xPct}
              y={mask.yPct}
              width={mask.wPct}
              height={mask.hPct}
              role={onToggleMask ? 'button' : undefined}
              tabIndex={onToggleMask ? 0 : undefined}
              aria-label={
                onToggleMask
                  ? isOpen
                    ? `Ocultar máscara ${index + 1}`
                    : `Revelar máscara ${index + 1}`
                  : undefined
              }
              onClick={onToggleMask ? () => onToggleMask(mask.id) : undefined}
              onKeyDown={
                onToggleMask
                  ? e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleMask(mask.id);
                      }
                    }
                  : undefined
              }
              class={onToggleMask ? 'cursor-pointer' : undefined}
              style={
                isOpen
                  ? {
                      fill: 'transparent',
                      stroke: 'var(--color-green)',
                      strokeWidth: '1.5px',
                    }
                  : {
                      fill: 'var(--color-brand-primary)',
                      fillOpacity: 0.96,
                      stroke: 'var(--color-border-default)',
                      strokeWidth: '1px',
                    }
              }
              strokeDasharray={isOpen ? '4 2' : undefined}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
    </div>
  );
}
