// Estado do cronômetro visto fora da aba Hoje (barra do celular). Quem desenha o relógio publica aqui.
export interface TimerStatus {
  started: boolean;
  running: boolean;
  /** "12:05" até uma hora; depois "1h02", que cabe no botão da barra. */
  label: string;
}

let status: TimerStatus = { started: false, running: false, label: '' };
const listeners = new Set<(next: TimerStatus) => void>();

export function timerBadgeLabel(totalSeconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h${pad(minutes)}` : `${pad(minutes)}:${pad(seconds % 60)}`;
}

export function getTimerStatus(): TimerStatus {
  return status;
}

export function publishTimerStatus(started: boolean, running: boolean, totalSeconds: number): void {
  const label = started ? timerBadgeLabel(totalSeconds) : '';
  if (status.started === started && status.running === running && status.label === label) return;
  status = { started, running, label };
  listeners.forEach(listener => listener(status));
}

export function onTimerStatus(listener: (next: TimerStatus) => void): () => void {
  listeners.add(listener);
  listener(status);
  return () => {
    listeners.delete(listener);
  };
}
