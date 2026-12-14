import { useState } from 'preact/hooks';
import { SegmentedControl } from '../../primitives/tabs.js';
import { Button } from '../../primitives/button.js';
import { Collapsible } from '../../primitives/collapsible.js';
import { Icon } from '../../primitives/icon.js';

export type ExecutionMode = 'agenda' | 'sequence';

export interface TodayExecutionModeSwitchProps {
  value: ExecutionMode;
  onChange: (mode: ExecutionMode) => void;
  dailyFocusMode?: boolean;
  onToggleDailyFocus?: (next: boolean) => void;
}

// No celular os ajustes começam recolhidos para o primeiro "Iniciar" aparecer sem rolar.
const startsCollapsed = () =>
  typeof globalThis.matchMedia === 'function' &&
  globalThis.matchMedia('(max-width: 760px)').matches;

export function TodayExecutionModeSwitch({
  value,
  onChange,
  dailyFocusMode = false,
  onToggleDailyFocus,
}: TodayExecutionModeSwitchProps) {
  const [open, setOpen] = useState(() => !startsCollapsed());
  const modeLabel = value === 'agenda' ? 'Agenda do dia' : 'Ciclo de estudos';
  // Recolhido, o título resume a escolha; aberto, os controles já mostram o modo e o "Só o plano".
  const foldTitle = open
    ? 'Modo de execução'
    : dailyFocusMode
      ? `${modeLabel} · Só o plano`
      : modeLabel;
  return (
    <Collapsible
      className="today-mode-fold"
      density="compact"
      icon="adjustments"
      title={foldTitle}
      open={open}
      onOpenChange={setOpen}
    >
      <div class="flex flex-wrap items-center gap-2">
        <SegmentedControl<ExecutionMode>
          label="Modo de execução"
          size="sm"
          className="today-execution-mode-switch"
          value={value}
          onChange={onChange}
          options={[
            { value: 'sequence', label: 'Ciclo de estudos', id: 'executionSequenceBtn' },
            { value: 'agenda', label: 'Agenda do dia', id: 'executionAgendaBtn' },
          ]}
        />
        {onToggleDailyFocus && (
          <Button
            id="dailyFocusToggleBtn"
            type="button"
            variant="ghost"
            size="small"
            className="daily-focus-toggle"
            aria-pressed={dailyFocusMode}
            onClick={() => onToggleDailyFocus(!dailyFocusMode)}
          >
            <Icon name="target" size={14} class="icon-inline" />
            Só o plano de hoje
            {/* Preferência ligada/desligada, como em Preferências: não compete com Iniciar. */}
            <span class="daily-focus-toggle__state">{dailyFocusMode ? 'Ligado' : 'Desligado'}</span>
          </Button>
        )}
      </div>
    </Collapsible>
  );
}
