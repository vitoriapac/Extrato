import { Icon } from '../primitives/icon.js';

export function DensityToggleContent({ compact }: { compact: boolean }) {
  return (
    <>
      <Icon name={compact ? 'baseline-density-small' : 'baseline-density-medium'} size={16} />
      <span class="theme-toggle-label">Densidade</span>
      <span class="pref-state">{compact ? 'Compacta' : 'Confortável'}</span>
    </>
  );
}

export function EssentialToggleContent({ on }: { on: boolean }) {
  return (
    <>
      <Icon name="sparkles" size={16} />
      <span class="theme-toggle-label">Só o essencial</span>
      <span class="pref-state">{on ? 'Ligado' : 'Desligado'}</span>
    </>
  );
}

export function ReviewReminderToggleContent({ state }: { state: string }) {
  return (
    <>
      <Icon name="clock" size={16} />
      <span class="theme-toggle-label">Lembrete</span>
      <span class="pref-state">{state}</span>
    </>
  );
}

export function TimerFocusToggleContent({ active }: { active: boolean }) {
  return (
    <>
      <Icon name={active ? 'x' : 'focus-2'} size={14} class="icon-inline" />
      {active ? 'Sair do modo foco' : 'Modo foco'}
    </>
  );
}
