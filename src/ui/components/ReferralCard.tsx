import { useState } from 'preact/hooks';
import { buildReferralUrl, REFERRAL_BONUS_DAYS } from '../../domain/billing/referral.js';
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
  const [copied, setCopied] = useState(false);
  const referralUrl = buildReferralUrl(referralCode);
  if (!referralUrl) return null;

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(referralUrl!);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
        onCopyReferral?.(referralUrl!);
      }
    } catch {
      setCopied(false);
    }
  }

  return (
    <div class="p-4 rounded-2xl border border-border-default bg-surface-subtle/60 flex flex-col gap-3">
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
              Quando um colega assinar pelo seu link, os dois ganham {REFERRAL_BONUS_DAYS} dias extras
              no Plano Pro automaticamente.
            </span>
          </div>
        </div>
        {convertedCount > 0 && (
          <Badge variant="highlight" icon="sparkles" className="rounded-full">
            {convertedCount} indicação(ões) · +{bonusDays}d ganhos
          </Badge>
        )}
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center gap-2">
        <code class="flex-1 px-3 py-2 rounded-xl border border-border-default bg-surface-card text-xs font-data text-content-primary truncate">
          {referralUrl}
        </code>
        <Button
          variant="secondary"
          size="small"
          iconLeft={copied ? 'check' : 'copy'}
          onClick={() => void handleCopy()}
          className="rounded-full shrink-0 whitespace-nowrap"
        >
          {copied ? 'Link copiado' : 'Copiar link de indicação'}
        </Button>
      </div>
    </div>
  );
}
