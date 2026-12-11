import { useState } from 'preact/hooks';
import {
  buildReferralShareMessage,
  buildReferralUrl,
  REFERRAL_BONUS_DAYS,
} from '../../domain/billing/referral.js';
import { pluralize } from '../../core/utils.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

export interface ReferralCardProps {
  referralCode: string;
  convertedCount?: number;
  bonusDays?: number;
  onCopyReferral?: (url: string) => void;
}

/**
 * Cartão de indicação na tela de conta: +30 dias de Pro para quem indica e para o indicado.
 */
export function ReferralCard({
  referralCode,
  convertedCount = 0,
  bonusDays = 0,
  onCopyReferral,
}: ReferralCardProps) {
  const [copiedMode, setCopiedMode] = useState<'url' | 'whatsapp' | null>(null);
  const referralUrl = buildReferralUrl(referralCode);
  if (!referralUrl) return null;

  async function handleCopy(mode: 'url' | 'whatsapp') {
    const text = mode === 'whatsapp' ? buildReferralShareMessage(referralUrl!) : referralUrl!;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedMode(mode);
        setTimeout(() => setCopiedMode(null), 2500);
        onCopyReferral?.(referralUrl!);
      }
    } catch {
      setCopiedMode(null);
    }
  }

  return (
    <div class="p-4 rounded-default border border-border-default bg-surface-subtle/60 flex flex-col gap-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex items-start gap-2.5">
          <span class="grid size-8 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0 mt-0.5">
            <Icon name="users" size={16} />
          </span>
          <div class="flex flex-col gap-0.5">
            <span class="text-sm font-semibold text-content-primary">
              Indique colegas e ganhe +{REFERRAL_BONUS_DAYS} dias de Pro
            </span>
            <span class="text-xs text-content-secondary leading-relaxed">
              Quando um colega assinar pelo seu link, os dois ganham {REFERRAL_BONUS_DAYS} dias
              extras no Plano Pro automaticamente.
            </span>
          </div>
        </div>
        <Badge variant="highlight" icon="sparkles" className="rounded">
          {convertedCount > 0
            ? `${pluralize(convertedCount, 'indicação', 'indicações')} · +${pluralize(bonusDays, 'dia')} no seu Pro`
            : 'Nenhuma indicação ainda'}
        </Badge>
      </div>

      <div class="flex flex-col gap-2">
        <code class="px-3 py-2 rounded-default border border-border-default bg-surface-card text-xs font-data text-content-primary truncate">
          {referralUrl}
        </code>
        <div class="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="small"
            iconLeft={copiedMode === 'url' ? 'check' : 'copy'}
            onClick={() => void handleCopy('url')}
            className="rounded shrink-0 whitespace-nowrap"
          >
            {copiedMode === 'url' ? 'Link copiado' : 'Copiar link'}
          </Button>
          <Button
            variant="tonal"
            size="small"
            iconLeft={copiedMode === 'whatsapp' ? 'check' : 'share'}
            onClick={() => void handleCopy('whatsapp')}
            className="rounded shrink-0 whitespace-nowrap"
          >
            {copiedMode === 'whatsapp' ? 'Mensagem copiada' : 'Copiar p/ WhatsApp'}
          </Button>
        </div>
      </div>
    </div>
  );
}
