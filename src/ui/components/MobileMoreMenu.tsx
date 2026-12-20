import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { BottomSheet } from '../primitives/bottom-sheet.js';
import { Icon, type IconName } from '../primitives/icon.js';
import { getTimerStatus, onTimerStatus } from '../timer-status.js';

export type MobileQuickAction = 'timer' | 'session' | 'questions' | 'search' | 'account';

export interface MobileMoreMenuProps {
  activeTab: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTab: (tabName: string) => void;
  onQuickAction?: (action: MobileQuickAction) => void;
  /** Fora do #mainContent, que fica inerte enquanto um modal está aberto. */
  sheetContainer?: Element | null;
}

const SECONDARY_TABS: ReadonlyArray<{ id: string; label: string; icon: IconName }> = [
  { id: 'questoes', label: 'Questões & Simulados', icon: 'list-check' },
  { id: 'desempenho', label: 'Desempenho', icon: 'chart-line' },
  { id: 'disciplinas', label: 'Disciplinas', icon: 'books' },
  { id: 'metas', label: 'Planejamento', icon: 'map-2' },
  { id: 'instrucoes', label: 'Instruções', icon: 'help-circle' },
];

const QUICK_ACTIONS: ReadonlyArray<{ id: MobileQuickAction; label: string; icon: IconName }> = [
  { id: 'timer', label: 'Estudar agora', icon: 'clock' },
  { id: 'session', label: 'Registrar estudo feito', icon: 'pencil' },
  { id: 'questions', label: 'Registrar questões', icon: 'list-check' },
];

// Barra flutuante do celular: Registrar no centro e Menu na ponta; cada um abre uma folha.
export function MobileMoreMenu({
  activeTab,
  open,
  onOpenChange,
  onSelectTab,
  onQuickAction,
  sheetContainer,
}: MobileMoreMenuProps) {
  const isSecondaryActive = SECONDARY_TABS.some(tab => tab.id === activeTab);
  const close = () => onOpenChange(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [timer, setTimer] = useState(getTimerStatus);
  useEffect(() => onTimerStatus(setTimer), []);
  // Ao trocar de seção o foco fica na página nova; só Esc/fechar devolve ao botão da barra.
  const navigatingRef = useRef(false);
  if (open || registerOpen) navigatingRef.current = false;
  const portal = (node: preact.ComponentChild) =>
    sheetContainer ? createPortal(node, sheetContainer) : node;
  // Folha aberta deixa o resto da página inerte e click() ali não faz nada: a ação espera o fechamento.
  const afterSheetCloses = (sheetId: string, run: () => void) => {
    const sheet = document.getElementById(sheetId) as HTMLDialogElement | null;
    if (sheet?.open) sheet.addEventListener('close', run, { once: true });
    else run();
  };

  return (
    <>
      {onQuickAction &&
        (timer.started ? (
          <button
            type="button"
            id="mobileRegisterButton"
            class={
              timer.running
                ? 'mobile-register-btn is-timer'
                : 'mobile-register-btn is-timer is-paused'
            }
            aria-label={`Voltar ao cronômetro ${timer.running ? 'em andamento' : 'pausado'}`}
            onClick={() => onQuickAction('timer')}
          >
            <Icon name={timer.running ? 'clock' : 'player-pause'} size={14} />
            <span aria-hidden="true">{timer.label}</span>
          </button>
        ) : (
          <button
            type="button"
            id="mobileRegisterButton"
            class="mobile-register-btn"
            aria-label="Registrar"
            aria-haspopup="dialog"
            aria-expanded={registerOpen}
            aria-controls="mobileRegisterSheet"
            onClick={() => setRegisterOpen(true)}
          >
            <Icon name="plus" size={24} />
          </button>
        ))}
      <button
        type="button"
        id="moreTabButton"
        class={isSecondaryActive ? 'tab-btn more-tab-btn active' : 'tab-btn more-tab-btn'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="mobileMoreMenu"
        onClick={() => onOpenChange(!open)}
      >
        <Icon name="menu" size={16} class="tab-icon" />
        <span class="tab-label">Menu</span>
      </button>
      {portal(
        <BottomSheet
          id="mobileMoreMenu"
          open={open}
          onClose={close}
          title="Menu"
          maxWidth="sm"
          className="mobile-more-sheet"
          restoreFocusOnClose={!navigatingRef.current}
        >
          <nav aria-label="Mais seções do extrato">
            <ul class="mobile-more-grid">
              {SECONDARY_TABS.map(tab => {
                const active = activeTab === tab.id;
                return (
                  <li key={tab.id}>
                    <button
                      type="button"
                      class={active ? 'mobile-more-tile active' : 'mobile-more-tile'}
                      data-more-tab={tab.id}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        navigatingRef.current = true;
                        onSelectTab(tab.id);
                      }}
                    >
                      <Icon name={tab.icon} size={20} />
                      <span>{tab.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          {/* No celular a linha de busca só aparece na Visão; aqui ela fica a um toque de qualquer aba. */}
          {onQuickAction && (
            <>
              <button
                type="button"
                class="mobile-more-action"
                data-more-action="search"
                onClick={() => {
                  navigatingRef.current = true;
                  afterSheetCloses('mobileMoreMenu', () => onQuickAction('search'));
                  close();
                }}
              >
                <Icon name="search" size={20} />
                <span>Buscar ações, páginas e tópicos</span>
              </button>
              <button
                type="button"
                class="mobile-more-action"
                data-more-action="account"
                onClick={() => {
                  navigatingRef.current = true;
                  afterSheetCloses('mobileMoreMenu', () => onQuickAction('account'));
                  close();
                }}
              >
                <Icon name="user" size={20} />
                <span>Entrar / Minha conta</span>
              </button>
            </>
          )}
        </BottomSheet>
      )}
      {onQuickAction &&
        portal(
          <BottomSheet
            id="mobileRegisterSheet"
            open={registerOpen}
            onClose={() => setRegisterOpen(false)}
            title="Registrar"
            maxWidth="sm"
            className="mobile-more-sheet"
            restoreFocusOnClose={!navigatingRef.current}
          >
            <ul class="mobile-more-actions" aria-label="Registrar">
              {QUICK_ACTIONS.map(action => (
                <li key={action.id}>
                  <button
                    type="button"
                    class="mobile-more-action"
                    data-more-action={action.id}
                    onClick={() => {
                      navigatingRef.current = true;
                      afterSheetCloses('mobileRegisterSheet', () => onQuickAction(action.id));
                      setRegisterOpen(false);
                    }}
                  >
                    <Icon name={action.icon} size={20} />
                    <span>{action.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </BottomSheet>
        )}
    </>
  );
}
