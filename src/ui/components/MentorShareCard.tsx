import { useState } from 'preact/hooks';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

export interface MentorLinkSummary {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
  lastViewedAt: string | null;
}

export interface MentorShareCardProps {
  links?: readonly MentorLinkSummary[];
  loading?: boolean;
  onCreateLink: (label?: string) => Promise<{ ok: boolean; shareUrl?: string; error?: string }>;
  onRevokeLink: (linkId: string) => Promise<{ ok: boolean; error?: string }>;
}

function formatDateBr(iso: string): string {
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

  async function handleCreate() {
    if (creating) return;
    setCreating(true);
    setError(null);
    setCreatedUrl(null);
    const res = await onCreateLink('Acompanhamento semanal');
    setCreating(false);
    if (!res.ok || !res.shareUrl) {
      setError(res.error || 'Não foi possível gerar o link agora.');
      return;
    }
    setCreatedUrl(res.shareUrl);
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
    setRevokingId(linkId);
    setError(null);
    const res = await onRevokeLink(linkId);
    setRevokingId(null);
    if (!res.ok) setError(res.error || 'Não foi possível revogar o link.');
    else if (links.length <= 1) setCreatedUrl(null);
  }

  return (
    <div class="p-4 rounded-2xl border border-border-default bg-surface-subtle/60 flex flex-col gap-3">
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
              concluídos — sem anotações pessoais.
            </span>
          </div>
        </div>
        {links.length > 0 && (
          <Badge variant="info" className="rounded-full">
            {links.length} ativo(s)
          </Badge>
        )}
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="small"
          iconLeft="plus"
          disabled={creating || loading}
          onClick={() => void handleCreate()}
          className="rounded-full"
        >
          {creating ? 'Gerando link…' : 'Gerar link para mentor'}
        </Button>
      </div>

      {createdUrl && (
        <div class="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl border border-border-default bg-surface-card">
          <code class="flex-1 text-xs font-data text-content-primary truncate">{createdUrl}</code>
          <Button
            variant="tonal"
            size="small"
            iconLeft={copied ? 'check' : 'copy'}
            onClick={() => void handleCopy()}
            className="rounded-full shrink-0"
          >
            {copied ? 'Link copiado' : 'Copiar link'}
          </Button>
        </div>
      )}

      {links.length > 0 && (
        <ul class="m-0 p-0 list-none flex flex-col gap-1.5">
          {links.map(link => (
            <li
              key={link.id}
              class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-border-default bg-surface-card text-xs"
            >
              <div class="flex flex-col">
                <span class="font-medium text-content-primary">{link.label}</span>
                <span class="text-content-secondary">
                  Expira em {formatDateBr(link.expiresAt)} · {link.viewCount} acesso(s)
                </span>
              </div>
              <Button
                variant="ghost"
                size="small"
                disabled={revokingId === link.id}
                onClick={() => void handleRevoke(link.id)}
                className="rounded-full text-danger"
              >
                {revokingId === link.id ? 'Revogando…' : 'Revogar'}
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
