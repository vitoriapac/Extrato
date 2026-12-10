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
const sameSummary = (a: CloudVersionSummary, b: CloudVersionSummary) =>
  a.subjects === b.subjects &&
  a.topics === b.topics &&
  a.sessions === b.sessions &&
  a.questions === b.questions;

export function CloudVersionsCard({
  onList,
  onRestore,
  getCurrent,
}: {
  onList: () => Promise<CloudVersionOption[] | null>;
  onRestore: (id: string, label: string) => Promise<boolean>;
  /** Resumo do que está neste aparelho, para comparar com cada cópia. */
  getCurrent?: () => CloudVersionSummary | null;
}) {
  const [current, setCurrent] = useState<CloudVersionSummary | null>(null);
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
    setCurrent(getCurrent?.() ?? null);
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
      ) : (
        <CloudVersionsList
          versions={versions}
          current={current}
          confirmId={confirmId}
          restoring={state === 'restoring'}
          onRestore={item => void restore(item)}
          onBlurItem={id => setConfirmId(value => (value === id ? null : value))}
        />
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

function CloudVersionsList({
  versions,
  current,
  confirmId,
  restoring,
  onRestore,
  onBlurItem,
}: {
  versions: CloudVersionOption[];
  current: CloudVersionSummary | null;
  confirmId: string | null;
  restoring: boolean;
  onRestore: (item: CloudVersionOption) => void;
  onBlurItem: (id: string) => void;
}) {
  // Cópia vazia não tem o que restaurar e, restaurada, apagaria o plano: some da lista.
  const visible = versions.filter(item => item.summary?.subjects !== 0);
  const hidden = versions.length - visible.length;
  return (
    <div class="flex flex-col gap-1.5 text-xs">
      {current && (
        <p class="m-0 text-content-secondary">
          Agora neste aparelho:{' '}
          <span class="text-content-primary">{cloudVersionSummaryText(current)}</span>
        </p>
      )}
      {visible.length === 0 ? (
        <p class="m-0 text-content-secondary">
          Nenhuma versão com dados ainda. A primeira aparece no próximo dia em que você sincronizar.
        </p>
      ) : (
        <ul aria-label="Versões na nuvem" class="m-0 p-0 list-none flex flex-col gap-1.5">
          {visible.map(item => {
            const same = Boolean(current && item.summary && sameSummary(current, item.summary));
            return (
              <li
                key={item.id}
                class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-default border border-border-default"
              >
                <span class="flex flex-col gap-0.5">
                  <span class="text-content-primary">
                    Cópia de {cloudVersionLabel(item.createdAt)}
                  </span>
                  {item.summary && (
                    <span class="text-content-secondary">
                      {cloudVersionSummaryText(item.summary)}
                      {same ? ' · mesmas contagens de agora' : ''}
                    </span>
                  )}
                </span>
                <Button
                  variant={confirmId === item.id ? 'danger' : 'ghost'}
                  size="small"
                  disabled={restoring}
                  onClick={() => onRestore(item)}
                  onBlur={() => onBlurItem(item.id)}
                  className="rounded"
                >
                  {confirmId === item.id ? 'Confirmar: substituir o atual' : 'Restaurar'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && (
        <p class="m-0 text-content-secondary">
          {hidden === 1 ? '1 cópia vazia oculta.' : `${hidden} cópias vazias ocultas.`}
        </p>
      )}
    </div>
  );
}
