import { useState } from 'preact/hooks';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';
import { pluralize } from '../../core/utils.js';

export interface MentorLinkSummary {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
  lastViewedAt: string | null;
  generatedAt?: string | null;
  mentorNote?: string | null;
  mentorNoteAt?: string | null;
  mentorNoteHistory?: Array<{ note: string; at: string }>;
}

export interface MentorShareCardProps {
  links?: readonly MentorLinkSummary[];
  loading?: boolean;
  onCreateLink: (label?: string) => Promise<{ ok: boolean; shareUrl?: string; error?: string }>;
  onRevokeLink: (linkId: string) => Promise<{ ok: boolean; error?: string }>;
}

function formatDateBr(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return '';
  }
}

/**
 * Cartão de compartilhamento somente-leitura com mentor/professor (Ideia 8).
 * Cria um snapshot resumido sem notas pessoais e permite revogação em 1 clique.
 */
export function MentorShareCard({
  links = [],
  loading = false,
  onCreateLink,
  onRevokeLink,
}: MentorShareCardProps) {
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mentorName, setMentorName] = useState('');
  // Revogar pede um segundo clique: o mentor perde o acesso e o endereço não volta.
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  async function handleCreate() {
    if (creating) return;
    setCreating(true);
    setError(null);
    setCreatedUrl(null);
    const name = mentorName.trim();
    const res = await onCreateLink(name ? `Mentor: ${name}` : 'Acompanhamento semanal');
    setCreating(false);
    if (!res.ok || !res.shareUrl) {
      setError(res.error || 'Não foi possível gerar o link agora.');
      return;
    }
    setCreatedUrl(res.shareUrl);
    setMentorName('');
    try {
      await navigator.clipboard?.writeText(res.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Usuário pode copiar pelo botão abaixo.
    }
  }

  async function handleCopy() {
    if (!createdUrl) return;
    try {
      await navigator.clipboard?.writeText(createdUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  async function handleRevoke(linkId: string) {
    if (revokingId) return;
    if (confirmRevokeId !== linkId) {
      setConfirmRevokeId(linkId);
      return;
    }
    setConfirmRevokeId(null);
    setRevokingId(linkId);
    setError(null);
    const res = await onRevokeLink(linkId);
    setRevokingId(null);
    if (!res.ok) setError(res.error || 'Não foi possível revogar o link.');
    else if (links.length <= 1) setCreatedUrl(null);
  }

  return (
    <div class="p-4 rounded-default border border-border-default bg-surface-subtle/60 flex flex-col gap-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex items-start gap-2.5">
          <span class="grid size-8 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0 mt-0.5">
            <Icon name="share" size={16} />
          </span>
          <div class="flex flex-col gap-0.5">
            <span class="text-sm font-semibold text-content-primary">
              Compartilhar progresso com Mentor
            </span>
            <span class="text-xs text-content-secondary leading-relaxed">
              Gera um link somente-leitura (validade de 30 dias) com horas, acertos e tópicos
              concluídos do concurso em foco, sem anotações pessoais. O resumo se atualiza sempre
              que você abre o app.
            </span>
          </div>
        </div>
        {links.length > 0 && (
          <Badge variant="info" className="rounded">
            {pluralize(links.length, 'ativo')}
          </Badge>
        )}
      </div>

      {/* A dica fica fora da linha: dentro do campo, o botão alinhava com ela, não com a caixa. */}
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-end gap-2">
          <InputField
            label="Nome do mentor (opcional)"
            size="compact"
            maxLength={50}
            value={mentorName}
            onInput={e => setMentorName((e.target as HTMLInputElement).value)}
            placeholder="Ex.: Prof. Carla"
            aria-describedby="mentorNameHint"
          />
          <Button
            variant="secondary"
            size="small"
            iconLeft="plus"
            disabled={creating || loading}
            onClick={() => void handleCreate()}
            className="rounded"
          >
            {creating ? 'Gerando link…' : 'Gerar link para mentor'}
          </Button>
        </div>
        <p id="mentorNameHint" class="m-0 text-xs text-content-secondary">
          Ajuda a saber qual link revogar depois.
        </p>
      </div>

      {createdUrl && (
        <div class="flex flex-col gap-1.5">
          <div class="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-default border border-border-default bg-surface-card">
            <code class="flex-1 text-xs font-data text-content-primary truncate">{createdUrl}</code>
            <Button
              variant="tonal"
              size="small"
              iconLeft={copied ? 'check' : 'copy'}
              onClick={() => void handleCopy()}
              className="rounded shrink-0"
            >
              {copied ? 'Link copiado' : 'Copiar link'}
            </Button>
          </div>
          <p class="text-xs text-content-secondary m-0">
            Copie e envie agora: por segurança, o endereço não aparece de novo. Se perder, gere
            outro.
          </p>
        </div>
      )}

      {links.length > 0 && (
        <ul class="m-0 p-0 list-none flex flex-col gap-1.5">
          {links.map(link => (
            <li
              key={link.id}
              class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-default border border-border-default bg-surface-card text-xs"
            >
              <div class="flex flex-col min-w-0 flex-1">
                <span class="font-medium text-content-primary">{link.label}</span>
                <span class="text-content-secondary">
                  Criado em {formatDateBr(link.createdAt)} · expira em{' '}
                  {formatDateBr(link.expiresAt)} · {pluralize(link.viewCount, 'acesso')}
                  {link.lastViewedAt ? ` · último em ${formatDateBr(link.lastViewedAt)}` : ''}
                  {link.generatedAt ? ` · resumo de ${formatDateBr(link.generatedAt)}` : ''}
                </span>
                {link.mentorNote && (
                  <span class="mt-1 text-content-primary whitespace-pre-line">
                    Recado{link.mentorNoteAt ? ` de ${formatDateBr(link.mentorNoteAt)}` : ''}: “
                    {link.mentorNote}”
                  </span>
                )}
                <MentorNoteHistory link={link} />
              </div>
              <Button
                variant={confirmRevokeId === link.id ? 'danger' : 'ghost'}
                size="small"
                disabled={revokingId === link.id}
                onClick={() => void handleRevoke(link.id)}
                onBlur={() => setConfirmRevokeId(id => (id === link.id ? null : id))}
                className={confirmRevokeId === link.id ? 'rounded' : 'rounded text-danger'}
              >
                {revokingId === link.id
                  ? 'Revogando…'
                  : confirmRevokeId === link.id
                    ? 'Confirmar: o mentor perde o acesso'
                    : 'Revogar'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" class="text-xs text-danger m-0">
          {error}
        </p>
      )}
    </div>
  );
}

/** Recados anteriores do mesmo link: o atual aparece acima; sem recado atual, todos são anteriores. */
function MentorNoteHistory({ link }: { link: MentorLinkSummary }) {
  const [open, setOpen] = useState(false);
  const history = link.mentorNoteHistory ?? [];
  const earlier = link.mentorNote ? history.slice(1) : history;
  if (earlier.length === 0) return null;
  const listId = `mentor-notes-${link.id}`;
  const count = earlier.length === 1 ? '1 recado anterior' : `${earlier.length} recados anteriores`;
  return (
    <div class="mt-1 flex flex-col items-start gap-1">
      <button
        type="button"
        class="p-0 bg-transparent border-0 text-content-secondary underline cursor-pointer"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(value => !value)}
      >
        {open ? `Ocultar ${count}` : `Ver ${count}`}
      </button>
      {open && (
        <ul id={listId} class="m-0 p-0 list-none flex flex-col gap-1">
          {earlier.map(item => (
            <li key={item.at} class="text-content-secondary whitespace-pre-line">
              {formatDateBr(item.at)}: “{item.note}”
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
