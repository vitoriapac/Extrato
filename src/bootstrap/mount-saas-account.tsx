import { render } from 'preact';
import { SaaSAccountIsland } from '../ui/components/SaaSAccountIsland.js';

export function mountSaaSAccount(documentRef: Document): void {
  const mountEl = documentRef?.getElementById?.('saasAccountMount');
  if (!mountEl) return;
  render(<SaaSAccountIsland />, mountEl);
}
