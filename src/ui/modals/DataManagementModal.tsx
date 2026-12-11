import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import {
  formatPersistentStorageSummary,
  getPersistentStorageStatus,
} from '../../storage/persistent-storage.js';

export interface DataManagementModalProps {
  open: boolean;
  onClose: () => void;
}

export function DataManagementModal({ open, onClose }: DataManagementModalProps): JSX.Element {
  const periodStartRef = useRef<HTMLInputElement | null>(null);
  const periodEndRef = useRef<HTMLInputElement | null>(null);
  const [storageStatusText, setStorageStatusText] = useState<string>('');

  useEffect(() => {
    // Estado inicial oculto definido apenas no mount para não sobrescrever alternância do ReportController.
    if (periodStartRef.current) periodStartRef.current.hidden = true;
    if (periodEndRef.current) periodEndRef.current.hidden = true;
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void getPersistentStorageStatus().then(status => {
      if (active) setStorageStatusText(formatPersistentStorageSummary(status));
    });
    return () => {
      active = false;
    };
  }, [open]);

  return (
    <Dialog
      id="dataManagementOverlay"
      open={open}
      onClose={onClose}
      title="Gerenciamento de dados e backup"
      titleId="dataManagementTitle"
      closeButtonId="closeDataManagementBtn"
      closeButtonAriaLabel="Fechar gerenciamento de dados"
      maxWidth="2xl"
      className={`data-management-dialog${open ? ' show' : ''}`}
    >
      {/* Botão desabilitado não recebe foco nem mostra title: o motivo do bloqueio fica escrito aqui. */}
      <p
        id="demoDataLockNote"
        data-demo-note
        hidden
        class="m-0 mb-4 p-3 rounded-default bg-surface-subtle text-xs text-content-secondary"
      >
        Na demonstração, backup, sincronização e limpeza ficam bloqueados para proteger seus dados
        reais. Saia da demonstração para usá-los.
      </p>
      <section class="flex flex-col gap-2 mb-4" aria-labelledby="dataLocationTitle">
        <h3 id="dataLocationTitle" class="m-0 text-sm font-semibold text-text">
          Onde ficam seus estudos
        </h3>
        <ul class="m-0 p-0 list-none grid gap-2 sm:grid-cols-3">
          <li class="p-3 rounded-default border border-border-default bg-surface-card flex flex-col gap-1">
            <strong class="text-sm text-text">Neste navegador</strong>
            <span class="text-xs text-content-secondary">
              Sempre ativo, sem conta. Limpar os dados do navegador apaga os estudos: exporte um
              backup de vez em quando.
            </span>
          </li>
          <li class="p-3 rounded-default border border-border-default bg-surface-card flex flex-col gap-1 items-start">
            <strong class="text-sm text-text">Nuvem do Extrato Pro</strong>
            <span class="text-xs text-content-secondary">
              Cópia automática na sua conta, para estudar no computador e no celular.
            </span>
            <Button
              variant="ghost"
              size="small"
              iconLeft="user"
              onClick={() => {
                onClose();
                document.dispatchEvent(new CustomEvent('extrato:open-account'));
              }}
            >
              Minha conta
            </Button>
          </li>
          <li class="p-3 rounded-default border border-border-default bg-surface-card flex flex-col gap-1 items-start">
            <strong class="text-sm text-text">Servidor próprio (avançado)</strong>
            <span class="text-xs text-content-secondary">
              Sincroniza com um servidor WebDAV seu, com criptografia de ponta a ponta.
            </span>
            <Button
              variant="ghost"
              size="small"
              id="openRemoteSyncBtn"
              iconLeft="cloud"
              data-demo-protected
            >
              Configurar servidor
            </Button>
          </li>
        </ul>
      </section>

      <div class="backup-block">
        <div>
          <div class="backup-title">Backup dos dados</div>
          <div class="backup-desc">
            Um arquivo com todos os seus estudos. Exporte de vez em quando para não perder nada e
            importe para restaurar em outro aparelho.
          </div>
          {storageStatusText ? (
            <p
              class="text-xs text-content-secondary mt-1"
              id="persistentStorageStatus"
              role="status"
            >
              {storageStatusText}
            </p>
          ) : null}
          <p class="backup-export-status" id="backupExportStatus" role="status" />
        </div>

        <div class="backup-actions flex flex-col gap-3 w-full">
          <div class="flex flex-wrap items-end gap-2 w-full">
            <SelectField
              id="reportPeriodSelect"
              label="Período do relatório"
              size="compact"
              className="backup-period"
              aria-label="Período do relatório"
              defaultValue="30"
              options={[
                { value: '7', label: 'Últimos 7 dias' },
                { value: '30', label: 'Últimos 30 dias' },
                { value: '60', label: 'Últimos 60 dias' },
                { value: '90', label: 'Últimos 90 dias' },
                { value: 'custom', label: 'Período personalizado' },
              ]}
            />
            <InputField
              inputRef={periodStartRef}
              type="date"
              id="reportPeriodStart"
              label="Início do período do relatório"
              hideLabel
              size="compact"
              aria-label="Início do período do relatório"
            />
            <InputField
              inputRef={periodEndRef}
              type="date"
              id="reportPeriodEnd"
              label="Fim do período do relatório"
              hideLabel
              size="compact"
              aria-label="Fim do período do relatório"
            />
            <Button variant="secondary" size="small" id="exportReportBtn" iconLeft="file-type-pdf">
              Exportar relatório PDF
            </Button>
          </div>
          <div class="flex flex-wrap items-center gap-2 w-full">
            <Button
              variant="secondary"
              size="small"
              id="exportBackupBtn"
              iconLeft="file-export"
              data-demo-protected
            >
              Exportar backup
            </Button>
            <Button
              variant="secondary"
              size="small"
              id="exportAutomaticBackupBtn"
              iconLeft="download"
              data-demo-protected
            >
              Baixar recuperação
            </Button>
            <Button
              variant="secondary"
              size="small"
              id="importBackupBtn"
              iconLeft="file-import"
              data-demo-protected
            >
              Importar backup
            </Button>
            <input
              type="file"
              id="importBackupFile"
              aria-label="Selecionar arquivo de backup"
              accept="application/json"
              class="hidden"
            />
          </div>
        </div>

        <section class="backup-danger-zone" aria-labelledby="dangerZoneTitle">
          <div>
            <strong id="dangerZoneTitle">Zona de perigo</strong>
            <span>
              Apaga permanentemente os dados deste navegador. A demonstração permanece isolada.
            </span>
          </div>
          <Button
            variant="danger"
            size="small"
            id="clearAllDataBtn"
            iconLeft="trash"
            data-demo-protected
          >
            Limpar todos os dados
          </Button>
        </section>
      </div>
    </Dialog>
  );
}
