import { useState } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';
import { QrCodeSvg } from '../primitives/qr-code.js';

export interface ConnectMobileCardProps {
  connectUrl?: string;
}

/**
 * Atalho visual com QR Code para o estudante abrir e sincronizar a conta no celular no Dia 1.
 */
export function ConnectMobileCard({
  connectUrl = 'https://extratoestudos.com.br/app?conta=1',
}: ConnectMobileCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(connectUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      setCopied(false);
    }
  }

  return (
    <div class="p-4 rounded-2xl border border-border-default bg-surface-subtle/60 flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-start gap-2.5">
          <span class="grid size-8 place-items-center rounded-full bg-info-bg text-accent shrink-0 mt-0.5">
            <Icon name="devices" size={16} />
          </span>
          <div class="flex flex-col gap-0.5">
            <span class="text-sm font-semibold text-content-primary">
              Conectar seu celular em 10 segundos
            </span>
            <span class="text-xs text-content-secondary">
              Entre com o mesmo e-mail no celular para estudar e revisar de qualquer lugar.
            </span>
          </div>
        </div>
        <Button
          variant="secondary"
          size="small"
          onClick={() => setExpanded(prev => !prev)}
          aria-expanded={expanded}
          className="rounded-full shrink-0"
        >
          {expanded ? 'Ocultar QR Code' : 'Mostrar QR Code'}
        </Button>
      </div>

      {expanded && (
        <div class="pt-3 border-t border-border-default flex flex-col sm:flex-row items-center gap-4">
          <QrCodeSvg
            value={connectUrl}
            size={128}
            label="QR Code para abrir sua conta do Extrato de Estudos no celular"
          />
          <div class="flex flex-col gap-2 text-xs text-content-secondary leading-relaxed">
            <span>
              1. Aponte a câmera do celular para o QR Code ao lado para abrir o aplicativo.
            </span>
            <span>
              2. Faça login com o mesmo e-mail desta conta para baixar seus estudos automaticamente.
            </span>
            <div>
              <Button
                variant="ghost"
                size="small"
                iconLeft={copied ? 'check' : 'copy'}
                onClick={() => void handleCopy()}
                className="rounded-full"
              >
                {copied ? 'Link copiado' : 'Copiar link para o celular'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
