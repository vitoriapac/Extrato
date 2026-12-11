import { useEffect, useState } from 'preact/hooks';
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
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [pendingChoice, setPendingChoice] = useState<'local' | 'remote' | null>(null);

  useEffect(() => {
    if (!open) {
      setBackupDownloaded(false);
      setPendingChoice(null);
    }
  }, [open]);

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

        <div class="p-4 rounded-default border-2 border-highlight-strong bg-surface-highlight flex flex-col gap-3">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <span class="grid size-8 place-items-center rounded-full bg-highlight text-on-highlight shrink-0 mt-0.5">
                <Icon name="shield-check" size={16} />
              </span>
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold text-content-primary">
                  Primeiro, guarde uma cópia (recomendado)
                </span>
                <span class="text-xs text-content-secondary leading-relaxed">
                  O backup salva tudo o que está neste navegador num arquivo. Com ele, nada se
                  perde, qualquer que seja a escolha.
                </span>
              </div>
            </div>
            <Button
              variant="cta"
              size="small"
              iconLeft={backupDownloaded ? 'circle-check' : 'download'}
              onClick={() => {
                onDownloadBackup();
                setBackupDownloaded(true);
              }}
              className="shrink-0 whitespace-nowrap rounded px-4"
            >
              Baixar backup JSON
            </Button>
          </div>
          {backupDownloaded && (
            <div
              role="status"
              class="flex items-center gap-2 text-xs text-green font-medium pt-2 border-t border-highlight-strong/25"
            >
              <Icon name="circle-check" size={14} class="shrink-0" />
              <span>
                Backup salvo neste aparelho. Agora você pode escolher uma opção abaixo com
                segurança.
              </span>
            </div>
          )}
        </div>

        {/* Comparativo de Versões */}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card Este Dispositivo */}
          <div class="p-4 rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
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
                onClick={() => setPendingChoice('local')}
                className="w-full rounded"
              >
                Substituir nuvem por este dispositivo
              </Button>
            </div>
          </div>

          {/* Card Nuvem */}
          <div class="p-4 rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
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
                onClick={() => setPendingChoice('remote')}
                className="w-full rounded"
              >
                Manter dados da nuvem
              </Button>
            </div>
          </div>
        </div>

        {pendingChoice && (
          <div
            role="alert"
            class="p-4 rounded-default border border-red/40 bg-red-bg flex flex-col gap-3"
          >
            <div class="flex items-start gap-2.5 text-xs text-red">
              <Icon name="alert-triangle" size={16} class="shrink-0 mt-0.5" />
              <div class="flex flex-col gap-1">
                <strong class="font-semibold">Confirmar substituição dos dados</strong>
                <span class="leading-relaxed">
                  {pendingChoice === 'local'
                    ? 'Os dados da nuvem serão substituídos permanentemente pelos estudos deste navegador.'
                    : 'Os estudos salvos apenas neste navegador serão substituídos permanentemente pelos dados da nuvem.'}
                </span>
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="small"
                onClick={() => setPendingChoice(null)}
                className="rounded"
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="small"
                onClick={() => {
                  const choice = pendingChoice;
                  setPendingChoice(null);
                  if (choice === 'local') {
                    onChooseLocal();
                  } else {
                    onChooseRemote();
                  }
                }}
                className="rounded px-5"
              >
                Confirmar substituição
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
