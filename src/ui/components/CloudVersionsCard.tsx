import { useState } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

export interface CloudVersionOption {
  id: string;
  createdAt: string;
}

/** "Início de 10/12 às 08:14": a cópia guarda o estado de antes da primeira mudança do dia. */
export function cloudVersionLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  return `início de ${day}, às ${time}`;
}

/** Versões diárias na nuvem (Pro): lista sob demanda e restaura com confirmação em dois passos. */
export function CloudVersionsCard({
  onList,
  onRestore,
}: {
  onList: () => Promise<CloudVersionOption[] | null>;
  onRestore: (id: string, label: string) => Promise<boolean>;
}) {
  const [versions, setVersions] = useState<CloudVersionOption[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'restoring'>('idle');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    setState('loading');
    setMessage(null);
    const list = await onList();
    if (list === null) {
      setState('error');
      return;
    }
    setVersions(list);
    setState('idle');
  }

  async function restore(item: CloudVersionOption) {
    if (confirmId !== item.id) {
      setConfirmId(item.id);
      return;
    }
    setState('restoring');
    const ok = await onRestore(item.id, cloudVersionLabel(item.createdAt));
    setConfirmId(null);
    setState('idle');
    setMessage(ok ? 'Versão restaurada.' : 'Não foi possível restaurar esta versão.');
  }

  return (
    <div class="p-4 rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
      <div class="flex items-start gap-3">
        <span class="grid size-8 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0">
          <Icon name="history" size={16} />
        </span>
        <div class="flex flex-col gap-0.5">
          <span class="text-sm font-semibold text-content-primary">Versões na nuvem</span>
          <span class="text-xs text-content-secondary leading-relaxed">
            Todo dia em que você estuda, a nuvem guarda como seus estudos estavam antes da primeira
            mudança. Ficam as 7 mais recentes.
          </span>
        </div>
      </div>

      {versions === null ? (
        <Button
          variant="secondary"
          size="small"
          onClick={() => void load()}
          disabled={state === 'loading'}
          className="rounded self-start"
        >
          {state === 'loading' ? 'Carregando…' : 'Ver versões'}
        </Button>
      ) : versions.length === 0 ? (
        <p class="m-0 text-xs text-content-secondary">
          Nenhuma versão ainda. A primeira aparece no próximo dia em que você sincronizar.
        </p>
      ) : (
        <ul aria-label="Versões na nuvem" class="m-0 p-0 list-none flex flex-col gap-1.5">
          {versions.map(item => (
            <li
              key={item.id}
              class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-default border border-border-default text-xs"
            >
              <span class="text-content-primary">Como estava no {cloudVersionLabel(item.createdAt)}</span>
              <Button
                variant={confirmId === item.id ? 'danger' : 'ghost'}
                size="small"
                disabled={state === 'restoring'}
                onClick={() => void restore(item)}
                onBlur={() => setConfirmId(id => (id === item.id ? null : id))}
                className="rounded"
              >
                {confirmId === item.id ? 'Confirmar: substituir o atual' : 'Restaurar'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {state === 'error' && (
        <p role="alert" class="m-0 text-xs text-danger">
          Não foi possível carregar as versões agora. Confira a conexão e tente de novo.
        </p>
      )}
      {message && (
        <p role="status" class="m-0 text-xs text-content-primary">
          {message}
        </p>
      )}
    </div>
  );
}
