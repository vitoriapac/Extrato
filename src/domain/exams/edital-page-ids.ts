// Editais com página pública (4.1). Arquivo à parte: o app lê ?edital= sem carregar o catálogo.
export const EDITAL_PAGE_IDS = [
  'bb-escriturario',
  'caixa-tbn',
  'caixa-tbn-ti',
  'tjsp-escrevente',
  'tjsp-oficial-justica',
  'pcsp-escrivao',
  'pcsp-investigador',
  'pcsp-delegado',
  'pcsp-perito-criminal',
  'prf-policial',
  'pf-agente-administrativo',
  'pf-delegado',
  'pf-escrivao',
  'pf-agente-policia',
  'pf-papiloscopista',
  'pf-perito-informatica',
  'pf-perito-contabil',
  'bb-agente-tecnologia',
  'inss-tecnico',
  'rfb-auditor-fiscal',
  'rfb-analista-tributario',
  'tse-analista-judiciario',
  'tse-tecnico-administrativo',
] as const;
export type EditalPageId = (typeof EDITAL_PAGE_IDS)[number];

/** Id do edital pedido em ?edital=, só se for um dos publicados. */
export function editalPageIdFromSearch(search: string): EditalPageId | null {
  const value = new URLSearchParams(search).get('edital');
  return (EDITAL_PAGE_IDS as readonly string[]).includes(value || '') ? (value as EditalPageId) : null;
}
