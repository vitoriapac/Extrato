// Recursos do aparelho para o app instalado. Tudo opcional: sem suporte, nada acontece.

let wakeLock: { release: () => Promise<void> } | null = null;
let wantScreenOn = false;
let visibilityHooked = false;

async function requestWakeLock(): Promise<void> {
  const api = (globalThis.navigator as any)?.wakeLock;
  if (!api || wakeLock) return;
  try {
    const lock = await api.request('screen');
    // O cronômetro pode ter parado enquanto o pedido estava pendente.
    if (!wantScreenOn) {
      await lock.release();
      return;
    }
    wakeLock = lock;
    lock.addEventListener?.('release', () => {
      if (wakeLock === lock) wakeLock = null;
    });
  } catch {
    // Bateria fraca ou aba oculta: o navegador recusa e a tela apaga como sempre.
  }
}

/** Mantém a tela acesa enquanto o cronômetro corre. */
export function keepScreenOn(on: boolean): void {
  wantScreenOn = on;
  const doc = globalThis.document;
  if (doc && !visibilityHooked) {
    visibilityHooked = true;
    // O navegador solta a trava quando o app sai da tela; ao voltar, pede de novo.
    doc.addEventListener('visibilitychange', () => {
      if (wantScreenOn && doc.visibilityState === 'visible') void requestWakeLock();
    });
  }
  if (on) {
    void requestWakeLock();
  } else if (wakeLock) {
    const lock = wakeLock;
    wakeLock = null;
    void lock.release().catch(() => {});
  }
}

/** Número no ícone do app instalado (Android e iOS 16.4+): revisões para hoje ou atrasadas. */
export function setReviewBadge(count: number): void {
  syncAgendaTabBadge(count);
  const nav = globalThis.navigator as any;
  if (typeof nav?.setAppBadge !== 'function') return;
  const request = count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge?.();
  void request?.catch?.(() => {});
}

/** O mesmo número na aba Agenda, para as revisões de hoje ficarem a um toque na barra do celular. */
function syncAgendaTabBadge(count: number): void {
  const tab = globalThis.document?.getElementById?.('tab-agenda');
  if (!tab) return;
  tab.querySelector('.tab-badge-slot')?.remove();
  if (count <= 0) return;
  const doc = tab.ownerDocument;
  const span = (className: string, text: string) => {
    const el = doc.createElement('span');
    el.className = className;
    el.textContent = text;
    return el;
  };
  const badge = span('tab-badge', count > 99 ? '99+' : String(count));
  badge.setAttribute('aria-hidden', 'true');
  const slot = span('tab-badge-slot', '');
  slot.append(
    badge,
    span('sr-only', `, ${count} ${count === 1 ? 'revisão para hoje' : 'revisões para hoje'}`)
  );
  tab.append(slot);
}
