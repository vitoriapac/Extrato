/** Módulo carregado na primeira necessidade (ou quando o navegador fica ocioso), fora do pacote da abertura. */
export function createLazyModule<T>(load: () => Promise<T>) {
  let value: T | null = null;
  let pending: Promise<T> | null = null;
  const get = (): Promise<T> =>
    (pending ??= load().then(
      loaded => (value = loaded),
      error => {
        pending = null; // falha de rede: a próxima chamada tenta de novo
        throw error;
      }
    ));
  return {
    current: (): T | null => value,
    get,
    /** Chama já se carregado; senão carrega e chama depois. */
    run: (use: (loaded: T) => void, onError?: (error: unknown) => void): void => {
      if (value) use(value);
      else get().then(use, onError);
    },
    preloadWhenIdle: (win: {
      requestIdleCallback?: (run: () => void, options?: { timeout: number }) => void;
    }): void => {
      const start = () => void get().catch(() => {});
      if (typeof win?.requestIdleCallback === 'function')
        win.requestIdleCallback(start, { timeout: 4000 });
      else setTimeout(start, 1500);
    },
  };
}
