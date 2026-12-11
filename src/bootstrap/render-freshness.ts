/** Número que só muda quando o conteúdo lido muda: compara os dados de verdade, sem depender de quem salvou. */
export function createDataRevision(read: () => string): () => number {
  let last: string | null = null;
  let revision = 0;
  return () => {
    const current = read();
    if (current !== last) {
      last = current;
      revision++;
    }
    return revision;
  };
}

/** Abas já desenhadas com os dados atuais: voltar a uma delas não precisa redesenhar. */
export function createTabFreshness(revision: () => number) {
  const drawn = new Map<string, number>();
  return {
    isFresh: (tab: string): boolean => drawn.has(tab) && drawn.get(tab) === revision(),
    mark: (tab: string): void => void drawn.set(tab, revision()),
    invalidate: (): void => drawn.clear(),
  };
}
