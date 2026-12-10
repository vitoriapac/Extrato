import { useState } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';
import { pluralize } from '../../core/utils.js';
import type { CloudVersionSummary } from '../../storage/cloud-saas-provider.js';

export interface CloudVersionOption {
  id: string;
  createdAt: string;
  summary?: CloudVersionSummary | null;
}

/** "12 disciplinas · 92 tópicos · 3 sessões · 30 questões"; vazio quando não há disciplina. */
export function cloudVersionSummaryText(summary: CloudVersionSummary): string {
  if (summary.subjects === 0) return 'Vazia: sem disciplinas';
  return [
    pluralize(summary.subjects, 'disciplina'),
    pluralize(summary.topics, 'tópico'),
    pluralize(summary.sessions, 'sessão', 'sessões'),
    pluralize(summary.questions, 'questão', 'questões'),
  ].join(' · ');
}

/** "10/12, às 08:14": hora em que a cópia foi guardada (antes da primeira mudança daquele dia). */
export function cloudVersionLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
  const time = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
  return `${day}, às ${time}`;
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
            No primeiro salvamento de cada dia, a nuvem guarda uma cópia de como seus estudos
            estavam antes dele. Ficam as 7 mais recentes.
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
              <span class="flex flex-col gap-0.5">
                <span class="text-content-primary">
                  Cópia de {cloudVersionLabel(item.createdAt)}
                </span>
                {item.summary && (
                  <span class="text-content-secondary">
                    {cloudVersionSummaryText(item.summary)}
                  </span>
                )}
              </span>
              {item.summary?.subjects === 0 ? (
                <span class="text-content-secondary">Sem nada para restaurar</span>
              ) : (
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
              )}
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
