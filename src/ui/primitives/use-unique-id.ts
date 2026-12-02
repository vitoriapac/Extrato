import { useRef } from 'preact/hooks';

let nextUniqueId = 0;

/**
 * Gera um identificador único globalmente entre múltiplas raízes `mountPreact`,
 * evitando colisões de `useId()` do Preact entre ilhas independentes no mesmo documento.
 */
export function useUniqueId(prefix = 'ui'): string {
  const ref = useRef<string | null>(null);
  if (ref.current === null) {
    nextUniqueId += 1;
    ref.current = `${prefix}-${nextUniqueId}`;
  }
  return ref.current;
}
