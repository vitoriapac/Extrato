import { useRef, useState } from 'preact/hooks';
import type { ImageOcclusionMask } from '../../../core/types.js';
import { Button } from '../../primitives/button.js';

export interface ImageOcclusionEditorProps {
  imageUrl: string;
  masks: ImageOcclusionMask[];
  onChangeMasks: (next: ImageOcclusionMask[]) => void;
}

interface DragBox {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

function nextMaskId(): string {
  return `mask_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Editor leve de oclusão de imagem por coordenadas normalizadas (0..100%).
 * Permite desenhar retângulos sobre a imagem sem duplicar nem recodificar o Blob original.
 */
export function ImageOcclusionEditor({
  imageUrl,
  masks,
  onChangeMasks,
}: ImageOcclusionEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragBox, setDragBox] = useState<DragBox | null>(null);

  function pointToPct(clientX: number, clientY: number): { xPct: number; yPct: number } | null {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { xPct, yPct };
  }

  function handlePointerDown(event: PointerEvent) {
    if (masks.length >= 12) return;
    const pt = pointToPct(event.clientX, event.clientY);
    if (!pt) return;
    (event.currentTarget as HTMLElement)?.setPointerCapture?.(event.pointerId);
    setDragBox({
      startX: pt.xPct,
      startY: pt.yPct,
      currentX: pt.xPct,
      currentY: pt.yPct,
    });
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragBox) return;
    const pt = pointToPct(event.clientX, event.clientY);
    if (!pt) return;
    setDragBox(prev => (prev ? { ...prev, currentX: pt.xPct, currentY: pt.yPct } : null));
  }

  function handlePointerUp() {
    if (!dragBox) return;
    const xPct = Number(Math.min(dragBox.startX, dragBox.currentX).toFixed(2));
    const yPct = Number(Math.min(dragBox.startY, dragBox.currentY).toFixed(2));
    const wPct = Number(Math.abs(dragBox.currentX - dragBox.startX).toFixed(2));
    const hPct = Number(Math.abs(dragBox.currentY - dragBox.startY).toFixed(2));
    setDragBox(null);

    if (wPct < 2 || hPct < 2 || masks.length >= 12) return;
    onChangeMasks([...masks, { id: nextMaskId(), xPct, yPct, wPct, hPct }]);
  }

  function handleAddCenteredMask() {
    if (masks.length >= 12) return;
    const offset = (masks.length % 4) * 5;
    onChangeMasks([
      ...masks,
      {
        id: nextMaskId(),
        xPct: Math.min(70, 20 + offset),
        yPct: Math.min(75, 20 + offset),
        wPct: 30,
        hPct: 16,
      },
    ]);
  }

  const draftRect = dragBox
    ? {
        x: Math.min(dragBox.startX, dragBox.currentX),
        y: Math.min(dragBox.startY, dragBox.currentY),
        w: Math.abs(dragBox.currentX - dragBox.startX),
        h: Math.abs(dragBox.currentY - dragBox.startY),
      }
    : null;

  return (
    <div class="rounded-default border border-border-default bg-surface-subtle p-3 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="font-semibold text-content-primary">
          Oclusão de imagem ({masks.length}/12 máscaras)
        </span>
        <div class="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="small"
            iconLeft="plus"
            disabled={masks.length >= 12}
            onClick={handleAddCenteredMask}
          >
            Adicionar máscara
          </Button>
          {masks.length > 0 && (
            <Button variant="ghost" size="small" onClick={() => onChangeMasks([])}>
              Limpar máscaras
            </Button>
          )}
        </div>
      </div>

      <p class="text-xs text-content-secondary m-0">
        Arraste sobre a imagem para ocultar a resposta visual no treino ativo, ou clique em uma
        máscara listada abaixo para removê-la.
      </p>

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragBox(null)}
        class="relative inline-block max-w-full select-none touch-none cursor-crosshair rounded border border-border-default overflow-hidden bg-surface-card"
      >
        <img
          src={imageUrl}
          alt="Área de marcação de oclusão na imagem"
          draggable={false}
          class="max-h-72 max-w-full object-contain block pointer-events-none"
        />
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          class="absolute inset-0 w-full h-full pointer-events-none"
        >
          {masks.map(mask => (
            <rect
              key={mask.id}
              x={mask.xPct}
              y={mask.yPct}
              width={mask.wPct}
              height={mask.hPct}
              style={{
                fill: 'var(--color-brand-primary)',
                fillOpacity: 0.78,
                stroke: 'var(--color-border-default)',
                strokeWidth: '1.5px',
              }}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {draftRect && draftRect.w > 0.5 && draftRect.h > 0.5 && (
            <rect
              x={draftRect.x}
              y={draftRect.y}
              width={draftRect.w}
              height={draftRect.h}
              style={{
                fill: 'var(--color-brand-primary)',
                fillOpacity: 0.45,
                stroke: 'var(--color-amber)',
                strokeWidth: '2px',
              }}
              strokeDasharray="4 2"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>

      {masks.length > 0 && (
        <div class="flex flex-wrap gap-1.5 pt-1">
          {masks.map((mask, index) => (
            <button
              key={mask.id}
              type="button"
              onClick={() => onChangeMasks(masks.filter(item => item.id !== mask.id))}
              aria-label={`Remover máscara ${index + 1}`}
              class="text-xs px-2 py-1 rounded border border-border-default bg-surface-card text-content-secondary hover:border-red hover:text-red cursor-pointer"
            >
              Remover máscara {index + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
