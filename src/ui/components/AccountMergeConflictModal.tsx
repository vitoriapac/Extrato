import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { Icon } from '../primitives/icon.js';

export interface AccountMergeConflictModalProps {
  open: boolean;
  onClose: () => void;
  localUpdatedAt?: string | null;
  remoteUpdatedAt?: string | null;
  onChooseRemote: () => void;
  onChooseLocal: () => void;
  onDownloadBackup: () => void;
}

export function AccountMergeConflictModal({
  open,
  onClose,
  localUpdatedAt,
  remoteUpdatedAt,
  onChooseRemote,
  onChooseLocal,
  onDownloadBackup,
}: AccountMergeConflictModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="saas"
      title="Conflito de Sincronização Encontrado"
      description="Encontramos dados neste navegador e também na sua conta da nuvem. Escolha qual versão manter."
      headerLeading={
        <span class="grid size-10 place-items-center rounded-full bg-highlight text-on-highlight shrink-0">
          <Icon name="alert-triangle" size={20} />
        </span>
      }
      maxWidth="lg"
      aria-label="Escolher versão dos dados entre este dispositivo e a nuvem"
    >
      <div class="flex flex-col gap-4 text-content-primary">
        <p class="text-xs text-content-secondary m-0 leading-relaxed">
          Só uma versão fica ativa após a escolha: a versão escolhida substitui a outra nos dois
          lugares.
        </p>

        <div class="p-4 rounded-2xl border-2 border-highlight-strong bg-surface-highlight flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <span class="grid size-8 place-items-center rounded-full bg-highlight text-on-highlight shrink-0 mt-0.5">
              <Icon name="shield-check" size={16} />
            </span>
            <div class="flex flex-col gap-0.5">
              <span class="text-sm font-semibold text-content-primary">
                Primeiro, guarde uma cópia (recomendado)
              </span>
              <span class="text-xs text-content-secondary leading-relaxed">
                O backup salva tudo o que está neste navegador num arquivo. Com ele, nada se perde,
                qualquer que seja a escolha.
              </span>
            </div>
          </div>
          <Button
            variant="cta"
            size="small"
            iconLeft="download"
            onClick={onDownloadBackup}
            className="shrink-0 whitespace-nowrap rounded-full px-4"
          >
            Baixar backup JSON
          </Button>
        </div>

        {/* Comparativo de Versões */}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card Este Dispositivo */}
          <div class="p-4 rounded-2xl border border-border-default bg-surface-card flex flex-col gap-3">
            <div class="flex items-center gap-2.5">
              <span class="grid size-8 place-items-center rounded-full bg-surface-subtle text-content-secondary shrink-0">
                <Icon name="device-laptop" size={16} />
              </span>
              <strong class="text-sm font-semibold text-content-primary">
                Este Dispositivo (Navegador)
              </strong>
            </div>
            <p class="text-xs font-data text-content-secondary m-0">
              {localUpdatedAt
                ? `Última alteração: ${localUpdatedAt}`
                : 'Contém registros recentes deste navegador'}
            </p>
            <p class="text-xs text-content-secondary m-0 leading-relaxed">
              A nuvem e seus outros aparelhos passam a ter os estudos deste navegador. O que existe
              só na nuvem é substituído.
            </p>
            <div class="pt-2 mt-auto">
              <Button
                variant="secondary"
                size="small"
                onClick={onChooseLocal}
                className="w-full rounded-full"
              >
                Substituir nuvem por este dispositivo
              </Button>
            </div>
          </div>

          {/* Card Nuvem */}
          <div class="p-4 rounded-2xl border border-border-default bg-surface-card flex flex-col gap-3">
            <div class="flex items-center gap-2.5">
              <span class="grid size-8 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0">
                <Icon name="cloud" size={16} />
              </span>
              <strong class="text-sm font-semibold text-content-primary">Dados na Nuvem</strong>
            </div>
            <p class="text-xs font-data text-content-secondary m-0">
              {remoteUpdatedAt
                ? `Última alteração: ${remoteUpdatedAt}`
                : 'Sincronizado a partir de outro aparelho'}
            </p>
            <p class="text-xs text-content-secondary m-0 leading-relaxed">
              Este navegador passa a ter os estudos da nuvem. O que existe só neste navegador é
              substituído.
            </p>
            <div class="pt-2 mt-auto">
              <Button
                variant="tonal"
                size="small"
                onClick={onChooseRemote}
                className="w-full rounded-full"
              >
                Manter dados da nuvem
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
