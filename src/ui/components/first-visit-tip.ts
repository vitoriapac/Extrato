import { renderIconSvg } from '../primitives/icon.js';

export const FIRST_VISIT_TIPS_KEY = 'extrato:first-visit-tips-dismissed';

// Uma frase por aba, para quem está começando (até o "Entendi"): o que é a tela e quando ela ganha vida.
// O Hoje não tem dica: a missão de primeiros passos já guia o iniciante ali.
export const FIRST_VISIT_TIPS: Readonly<Record<string, { title: string; text: string }>> = {
  agenda: {
    title: 'A agenda se preenche sozinha',
    text: 'Quando você marca "Terminei este tópico" ao salvar a sessão, as revisões aparecem aqui, a primeira no dia seguinte. Você também pode marcar simulados e compromissos.',
  },
  questoes: {
    title: 'Resolveu questões? Anote aqui',
    text: 'Resolva em qualquer site ou livro e registre quantas fez e quantas acertou. Os números desta página aparecem a partir do 1º registro.',
  },
  desempenho: {
    title: 'Os gráficos precisam de alguns registros',
    text: 'Depois de umas 3 sessões e alguns registros de questões, esta aba mostra onde você evolui. Até lá, a leitura é provisória.',
  },
  disciplinas: {
    title: 'Suas matérias e tópicos do edital',
    text: 'Marque um tópico como concluído quando terminar a teoria: é isso que agenda as revisões dele.',
  },
  metas: {
    title: 'Ajustes do plano ficam aqui',
    text: 'Troque a data da prova ou as horas por dia quando a rotina mudar. Simuladores e histórico ficam úteis depois de algumas semanas.',
  },
};

type TipStorage = Pick<Storage, 'getItem' | 'setItem'> | null | undefined;

// Ler localStorage pode lançar (iframe restrito): o acesso fica dentro dos try.
const defaultStorage = (): TipStorage => globalThis.localStorage;

function readDismissed(storage: TipStorage = defaultStorage()): string[] {
  try {
    const parsed = JSON.parse(storage?.getItem(FIRST_VISIT_TIPS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function dismissFirstVisitTip(tab: string, storage?: TipStorage): void {
  try {
    storage ??= defaultStorage();
    const dismissed = readDismissed(storage);
    if (!dismissed.includes(tab))
      storage?.setItem(FIRST_VISIT_TIPS_KEY, JSON.stringify([...dismissed, tab]));
  } catch {
    // Sem storage, a dica some só nesta visita.
  }
}

/** Mostra (ou retira) a dica no topo do painel da aba aberta. */
export function syncFirstVisitTip(
  doc: Document,
  tab: string,
  { isBeginner, storage }: { isBeginner: boolean; storage?: TipStorage }
): void {
  doc.querySelector('[data-first-visit-tip]')?.remove();
  const tip = FIRST_VISIT_TIPS[tab];
  const panel = doc.getElementById(`panel-${tab}`);
  if (!tip || !panel || !isBeginner) return;
  let dismissed: string[];
  try {
    dismissed = readDismissed(storage ?? defaultStorage());
  } catch {
    dismissed = [];
  }
  if (dismissed.includes(tab)) return;
  panel.insertAdjacentHTML(
    'afterbegin',
    `<aside class="first-visit-tip" data-first-visit-tip="${tab}" role="note" aria-labelledby="firstVisitTipTitle">${renderIconSvg('bulb', { size: 16, className: 'shrink-0' })}<div><strong id="firstVisitTipTitle">${tip.title}</strong><p>${tip.text}</p></div><button type="button" class="btn ghost small" data-first-visit-tip-dismiss="${tab}">Entendi</button></aside>`
  );
}
