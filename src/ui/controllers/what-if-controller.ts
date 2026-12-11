import { h } from 'preact';
import {
  guardEntitlementLimit,
  isEntitlementAllowed,
} from '../../application/billing/paywall-triggers.js';
import { mountPreact, unmountPreact } from '../preact-mount.js';
import type { WhatIfSimulatorModalProps } from '../forecasts/WhatIfSimulatorModal.js';

export interface WhatIfControllerContext {
  getContainer: () => HTMLElement | null;
  getState: () => unknown;
  getCurrentMetrics?: () => WhatIfSimulatorModalProps['currentMetrics'];
}

export function createWhatIfController(context: WhatIfControllerContext) {
  let isOpen = false;
  // Free: abre uma prévia com um cenário completo; os outros levam ao paywall.
  let previewOnly = false;
  let loadedModal:
    typeof import('../forecasts/WhatIfSimulatorModal.js').WhatIfSimulatorModal | null = null;
  let loadingModal: Promise<void> | null = null;

  function renderModal() {
    const container = context.getContainer();
    if (!container) return;

    if (!isOpen) {
      unmountPreact(container);
      return;
    }

    if (!loadedModal) {
      loadingModal ||= import('../forecasts/WhatIfSimulatorModal.js')
        .then(mod => {
          loadedModal = mod.WhatIfSimulatorModal;
          if (isOpen) renderModal();
        })
        .finally(() => {
          loadingModal = null;
        });
      return;
    }

    mountPreact(
      h(loadedModal, {
        open: isOpen,
        onClose: close,
        rawState: context.getState(),
        currentMetrics: context.getCurrentMetrics?.(),
        previewOnly,
        onUnlock: unlock,
      }),
      container
    );
  }

  function open() {
    previewOnly = !isEntitlementAllowed({ kind: 'what_if' });
    isOpen = true;
    renderModal();
  }

  function unlock() {
    close();
    guardEntitlementLimit({ kind: 'what_if' });
  }

  function close() {
    isOpen = false;
    renderModal();
  }

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}
