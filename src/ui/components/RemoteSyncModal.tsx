import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';

export type RemoteSyncField = 'serverUrl' | 'username' | 'password' | 'passphrase';

export interface RemoteSyncModalProps {
  open: boolean;
  serverUrl: string;
  username: string;
  password: string;
  passphrase: string;
  passphraseHint: string;
  statusText: string;
  statusError: boolean;
  statusVisible: boolean;
  onFieldChange: (field: RemoteSyncField, value: string) => void;
  onClose: () => void;
  onSaveConfig: () => void;
  onTestConnection: () => void;
  onReconcile: () => void;
  onPush: () => void;
  onPull: () => void;
}

export function RemoteSyncModal({
  open,
  serverUrl,
  username,
  password,
  passphrase,
  passphraseHint,
  statusText,
  statusError,
  statusVisible,
  onFieldChange,
  onClose,
  onSaveConfig,
  onTestConnection,
  onReconcile,
  onPush,
  onPull,
}: RemoteSyncModalProps): JSX.Element {
  const passphraseRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      passphraseRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open]);

  const statusClass = statusError
    ? 'rounded-xl border border-red/40 bg-red-bg text-red px-3.5 py-3 text-sm leading-relaxed'
    : 'rounded-xl border border-border-emphasis bg-info-bg text-text-primary px-3.5 py-3 text-sm leading-relaxed';

  return (
    <Dialog
      id="remoteSyncOverlay"
      open={open}
      onClose={onClose}
      variant="saas"
      title="Sincronização em Nuvem (WebDAV + E2EE)"
      description="Conecte-se ao seu Nextcloud, ownCloud ou WebDAV pessoal com criptografia ponta a ponta."
      headerLeading={
        <span class="grid size-10 place-items-center rounded-full bg-highlight text-on-highlight shrink-0">
          <Icon name="cloud" size={20} />
        </span>
      }
      maxWidth="xl"
      className={open ? 'show' : ''}
      aria-describedby="remoteSyncDescription"
      footer={
        <div class="w-full flex flex-wrap justify-end gap-2">
          <Button variant="ghost" id="closeRemoteSyncBtn" onClick={onClose} className="rounded-full">
            Fechar
          </Button>
          <Button
            variant="primary"
            id="saveRemoteSyncConfigBtn"
            onClick={onSaveConfig}
            className="rounded-full px-5"
          >
            Salvar URL e usuário
          </Button>
        </div>
      }
    >
      <div class="flex flex-col gap-4 text-text-primary">
        <p id="remoteSyncDescription" class="text-sm text-text-secondary leading-relaxed m-0">
          Conecte-se ao seu Nextcloud, ownCloud ou WebDAV pessoal. Os dados são{' '}
          <strong class="text-text-primary font-semibold">
            criptografados com AES-GCM 256 bits
          </strong>{' '}
          antes do envio. O servidor nunca tem acesso ao conteúdo dos seus estudos.
        </p>

        <InputField
          type="url"
          id="remoteSyncUrl"
          label="URL da pasta WebDAV"
          fullWidth
          value={serverUrl}
          onInput={event =>
            onFieldChange('serverUrl', (event.currentTarget as HTMLInputElement).value)
          }
          placeholder="https://meu-nextcloud.com/remote.php/dav/files/usuario/estudos/"
        />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <InputField
            type="text"
            id="remoteSyncUsername"
            label="Usuário WebDAV"
            fullWidth
            value={username}
            onInput={event =>
              onFieldChange('username', (event.currentTarget as HTMLInputElement).value)
            }
            placeholder="usuario"
          />

          <InputField
            type="password"
            id="remoteSyncPassword"
            label="Senha / App Password"
            fullWidth
            value={password}
            onInput={event =>
              onFieldChange('password', (event.currentTarget as HTMLInputElement).value)
            }
            placeholder="••••••••"
            autocomplete="off"
          />
        </div>

        <p class="text-xs text-text-secondary leading-relaxed m-0">
          Somente a URL, o usuário e a data da última sincronização são salvos neste navegador. A
          senha e a chave precisam ser informadas a cada sessão. O servidor precisa usar https:// e
          permitir acesso (CORS) a partir deste endereço — no Nextcloud/ownCloud, isso costuma
          exigir um app ou ajuste de CORS no servidor.
        </p>

        <div class="flex flex-col gap-2">
          <InputField
            inputRef={passphraseRef}
            type="password"
            id="remoteSyncPassphrase"
            label="Chave de Criptografia Mestre (E2EE)"
            fullWidth
            value={passphrase}
            onInput={event =>
              onFieldChange('passphrase', (event.currentTarget as HTMLInputElement).value)
            }
            placeholder="Frase secreta para cifrar/decifrar os dados"
            aria-describedby="remoteSyncPassphraseHelp remoteSyncPassphraseHint"
          />
          <small id="remoteSyncPassphraseHelp" class="block text-xs text-text-secondary">
            Guarde esta chave. Sem ela, os dados na nuvem não poderão ser decifrados.
          </small>
          <small
            id="remoteSyncPassphraseHint"
            aria-live="polite"
            class="block text-xs text-text-secondary"
          >
            {passphraseHint}
          </small>
        </div>

        <div
          id="remoteSyncStatusBox"
          hidden={!statusVisible}
          role={statusError ? 'alert' : 'status'}
          class={statusClass}
        >
          <span id="remoteSyncStatusMsg">{statusText}</span>
        </div>

        <div class="flex flex-wrap gap-2">
          <Button variant="ghost" size="small" id="testRemoteSyncBtn" onClick={onTestConnection}>
            Testar conexão
          </Button>
          <Button variant="ghost" size="small" id="reconcileRemoteSyncBtn" onClick={onReconcile}>
            Verificar status
          </Button>
          <Button
            variant="tonal"
            size="small"
            id="pushRemoteSyncBtn"
            iconLeft="cloud-upload"
            onClick={onPush}
          >
            Enviar para nuvem
          </Button>
          <Button
            variant="tonal"
            size="small"
            id="pullRemoteSyncBtn"
            iconLeft="cloud-download"
            onClick={() => onPull()}
          >
            Baixar da nuvem
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
