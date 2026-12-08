import type { JSX } from 'preact';
import { encodeQrMatrix } from '../../domain/ui/qr-matrix.js';

export interface QrCodeSvgProps {
  value: string;
  size?: number;
  label: string;
  className?: string;
}

/**
 * Renderiza um QR Code SVG vetorial acessível sem dependências externas.
 */
export function QrCodeSvg({
  value,
  size = 136,
  label,
  className = '',
}: QrCodeSvgProps): JSX.Element {
  const { size: matrixSize, modules } = encodeQrMatrix(value);
  const quiet = 2;
  const viewSize = matrixSize + quiet * 2;
  const paths: string[] = [];

  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      if (modules[r][c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return (
    <div
      class={`inline-flex p-2 rounded-default border border-border-default bg-surface-card text-heading ${className}`.trim()}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        shape-rendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <path d={paths.join('')} fill="currentColor" />
      </svg>
    </div>
  );
}
