import { createPortal } from 'preact/compat';
import { useRef } from 'preact/hooks';
import { BottomSheet } from '../primitives/bottom-sheet.js';
import { Icon, type IconName } from '../primitives/icon.js';

export type MobileQuickAction = 'session' | 'questions';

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
  { id: 'desempenho', label: 'Desempenho', icon: 'chart-line' },
  { id: 'disciplinas', label: 'Disciplinas', icon: 'books' },
  { id: 'metas', label: 'Planejamento', icon: 'map-2' },
  { id: 'instrucoes', label: 'Instruções', icon: 'help-circle' },
];

const QUICK_ACTIONS: ReadonlyArray<{ id: MobileQuickAction; label: string; icon: IconName }> = [
  { id: 'session', label: 'Registrar estudo feito', icon: 'pencil' },
  { id: 'questions', label: 'Registrar questões', icon: 'list-check' },
];

// No celular o "Mais" é uma folha que sobe da barra: alvos grandes ao alcance do polegar.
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
  // Ao trocar de seção o foco fica na página nova; só Esc/fechar devolve ao botão "Mais".
  const navigatingRef = useRef(false);
  if (open) navigatingRef.current = false;
  const portal = (node: preact.ComponentChild) =>
    sheetContainer ? createPortal(node, sheetContainer) : node;

  return (
    <>
      <button
        type="button"
        id="moreTabButton"
        class={isSecondaryActive ? 'tab-btn more-tab-btn active' : 'tab-btn more-tab-btn'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="mobileMoreMenu"
        onClick={() => onOpenChange(!open)}
      >
        <Icon name="dots" size={16} class="tab-icon" />
        <span class="tab-label">Mais</span>
      </button>
      {portal(
        <BottomSheet
          id="mobileMoreMenu"
          open={open}
          onClose={close}
          title="Mais seções"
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
          {onQuickAction && (
            <ul class="mobile-more-actions" aria-label="Registrar">
              {QUICK_ACTIONS.map(action => (
                <li key={action.id}>
                  <button
                    type="button"
                    class="mobile-more-action"
                    data-more-action={action.id}
                    onClick={() => {
                      navigatingRef.current = true;
                      close();
                      onQuickAction(action.id);
                    }}
                  >
                    <Icon name={action.icon} size={16} />
                    <span>{action.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </BottomSheet>
      )}
    </>
  );
}
