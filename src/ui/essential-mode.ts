// Essential mode (F10) decorations: evidence-based locks for advanced analyses and short term hints.
import {
  ADVANCED_UNLOCK_RULES,
  evaluateAdvancedUnlocks,
  type AdvancedKey,
} from '../domain/analytics/advanced-unlocks.js';

export const TERM_HINTS: Readonly<Record<string, string>> = Object.freeze({
  prontidao:
    'Nota de 0 a 100 que junta cobertura, domínio, retenção, consistência e simulados. Não é chance de aprovação.',
  conteudo: 'Parte dos tópicos do edital que você já concluiu.',
  revisoes: 'Revisões marcadas de hoje em diante, na agenda e no calendário.',
  sequencia: 'Dias seguidos com estudo, questões ou simulado registrados.',
  dominio: 'Acerto ponderado pela recência e pela amostra em cada tópico ou disciplina.',
  retencao:
    'Estabilidade da memória, estimada pelas revisões no prazo, pelos acertos recentes e pelo intervalo desde a última revisão.',
  aderencia: 'Parte do tempo ou das atividades planejadas que foi executada no período.',
});

let hintCount = 0;

/** Adds a "?" next to each [data-term] label that shows its short hint when pressed. */
export function decorateTermHints(root: ParentNode = document) {
  if (typeof root?.querySelectorAll !== 'function') return;
  root.querySelectorAll<HTMLElement>('[data-term]:not([data-term-ready])').forEach(label => {
    const hint = TERM_HINTS[label.dataset.term || ''];
    if (!hint) return;
    label.dataset.termReady = '';
    const doc = label.ownerDocument;
    const id = `termHint${++hintCount}`;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'term-hint';
    button.setAttribute('aria-label', `O que é ${label.textContent?.trim()}?`);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', id);
    const text = doc.createElement('span');
    text.id = id;
    text.className = 'term-hint-text';
    text.hidden = true;
    text.textContent = hint;
    button.addEventListener('click', () => {
      text.hidden = !text.hidden;
      button.setAttribute('aria-expanded', String(!text.hidden));
    });
    // The "?" is drawn by CSS and the hint sits after the label, so the label text stays the term itself.
    label.append(button);
    label.after(text);
  });
}

export type AdvancedUnlocks = ReturnType<typeof evaluateAdvancedUnlocks>;
// `released`: chaves já liberadas em algum momento (lista do aviso); uma vez liberado, nunca volta a bloquear.
type DecorationContext = {
  essentialOn: boolean;
  unlocks: AdvancedUnlocks;
  released?: readonly string[];
  /** Chaves que o plano (Pro) libera: abrem sempre, com um aviso de poucos dados em vez do bloqueio. */
  planReleased?: readonly string[];
};

// Blocos que a pessoa abriu com "Ver mesmo assim"; vale até recarregar e sobrevive aos renders.
const openedKeys = new Set<string>();
let lastContext: DecorationContext | null = null;

function openBlock(block: HTMLElement) {
  if (block.dataset.advancedLocked === undefined) return;
  block.hidden = false;
  delete block.dataset.advancedLocked;
}

/** Opens a [data-advanced] block and drops its lock line; callers that jump to a block (Ctrl+K, deep links) use this so essential mode never strands them. */
export function revealAdvanced(block: HTMLElement | null | undefined, focus = true) {
  if (!block) return;
  const key = block.dataset.advancedKey;
  block.classList.add('is-advanced-open');
  openBlock(block);
  if (key) {
    openedKeys.add(key);
    // Uma linha vale por chave: abre todos os blocos da chave e some com a linha.
    const doc = block.ownerDocument;
    doc.querySelectorAll<HTMLElement>(`[data-advanced-key="${key}"]`).forEach(openBlock);
    doc
      .querySelectorAll(`.advanced-locked[data-advanced-for="${key}"]`)
      .forEach(line => line.remove());
  }
  if (!focus) return;
  if (!block.matches('button,a,summary,input,select,textarea,[tabindex]')) block.tabIndex = -1;
  block.focus({ preventScroll: true });
}

/**
 * Essencial ligado: cada [data-advanced] com chave conhecida fica aberto se a evidência já libera,
 * ou escondido atrás de uma linha de bloqueio com "Ver mesmo assim". Idempotente: roda a cada render.
 * Sem `ctx`, usa o último recebido (renders parciais de um container).
 */
export function decorateAdvancedReveals(
  root: ParentNode = document,
  ctx: DecorationContext | null = lastContext
) {
  if (ctx) lastContext = ctx;
  if (!ctx || typeof root?.querySelectorAll !== 'function') return;
  // Blocos movidos entre containers deixam a linha para trás; recomeçar evita linhas órfãs.
  root.querySelectorAll('.advanced-locked').forEach(line => line.remove());
  const lines = new Set<string>();
  root.querySelectorAll<HTMLElement>('[data-advanced]').forEach(block => {
    const key = block.dataset.advancedKey as AdvancedKey | undefined;
    const rule = key ? ADVANCED_UNLOCK_RULES[key] : undefined;
    const unlock = key ? ctx.unlocks[key] : undefined;
    if (key && rule && unlock && !unlock.unlocked && ctx.planReleased?.includes(key)) {
      openBlock(block);
      const lineId = `${key}|${block.closest('[role="tabpanel"]')?.id ?? ''}`;
      if (lines.has(lineId)) return;
      lines.add(lineId);
      // Mesma classe da linha de bloqueio: a limpeza do início de cada render tira as duas.
      const note = block.ownerDocument.createElement('p');
      note.className = 'advanced-locked advanced-lowdata';
      note.dataset.advancedFor = key;
      note.textContent = `Poucos dados ainda: ${rule.label} fica confiável com ${unlock.need} ${unlock.unitLabel} (você tem ${unlock.have}).`;
      block.before(note);
      return;
    }
    if (
      !ctx.essentialOn ||
      !key ||
      !rule ||
      !unlock ||
      unlock.unlocked ||
      openedKeys.has(key) ||
      ctx.released?.includes(key) ||
      block.classList.contains('is-advanced-open')
    ) {
      openBlock(block);
      return;
    }
    block.hidden = true;
    block.dataset.advancedLocked = '';
    // No máximo uma linha por chave em cada painel (a mesma chave pode viver em abas diferentes).
    const lineId = `${key}|${block.closest('[role="tabpanel"]')?.id ?? ''}`;
    if (lines.has(lineId)) return;
    const doc = block.ownerDocument;
    const line = doc.createElement('p');
    line.className = 'advanced-locked';
    line.dataset.advancedFor = key;
    lines.add(lineId);
    line.textContent = `${rule.label} · fica confiável com ${unlock.need} ${unlock.unitLabel} (você tem ${unlock.have})`;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'btn ghost small';
    button.textContent = 'Ver mesmo assim';
    button.setAttribute('aria-label', `Ver mesmo assim: ${rule.label}`);
    button.addEventListener('click', () => revealAdvanced(block));
    line.append(button);
    block.before(line);
  });
}

/**
 * Avisa uma vez cada análise recém-liberada. A primeira chamada (nada gravado) e o modo completo
 * só gravam em silêncio, para quem atualiza o app não receber uma rajada de avisos.
 */
export function createUnlockNotifier({
  storage,
  key = 'studytrack.essential.unlocked',
}: {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  key?: string;
}) {
  const read = (): string[] | null => {
    try {
      const parsed = JSON.parse(storage?.getItem(key) ?? 'null');
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  return {
    /** Chaves já liberadas em algum momento, para o bloco nunca voltar a bloquear. */
    released: (): string[] => read() ?? [],
    notify(unlocks: AdvancedUnlocks, essentialOn: boolean): string | null {
      const open = (Object.keys(ADVANCED_UNLOCK_RULES) as AdvancedKey[]).filter(
        k => unlocks[k]?.unlocked
      );
      const seen = read();
      const fresh = seen ? open.filter(k => !seen.includes(k)) : [];
      if (!seen || fresh.length) {
        try {
          storage?.setItem(key, JSON.stringify([...new Set([...(seen ?? []), ...open])]));
        } catch {
          // Modo privado: sem registro, nada é anunciado.
        }
      }
      if (!essentialOn || !fresh.length) return null;
      return fresh.length === 1
        ? `Nova análise liberada: ${ADVANCED_UNLOCK_RULES[fresh[0] as AdvancedKey].label}`
        : `${fresh.length} análises liberadas`;
    },
  };
}

/** Evidência mínima para sugerir o modo completo a quem começou no Essencial. */
export const ESSENTIAL_GRADUATION_DAYS = 14;
export const ESSENTIAL_GRADUATION_QUESTIONS = 300;

/**
 * Dias distintos com estudo ou questões e total de questões; quando um dos dois passa do mínimo,
 * as análises completas já têm o que mostrar e o modo completo pode ser oferecido.
 */
export function essentialGraduation({
  studySessions = [],
  questoes = [],
}: {
  studySessions?: Array<{ date?: string | null }>;
  questoes?: Array<{ date?: string | null; resolved?: number }>;
}): { ready: boolean; days: number; questions: number } {
  const days = new Set(
    [...studySessions, ...questoes].map(item => item?.date).filter(Boolean) as string[]
  ).size;
  const questions = questoes.reduce(
    (sum, item) => sum + Math.max(0, Number(item?.resolved) || 0),
    0
  );
  return {
    ready: days >= ESSENTIAL_GRADUATION_DAYS || questions >= ESSENTIAL_GRADUATION_QUESTIONS,
    days,
    questions,
  };
}

/**
 * Aviso único no topo da Visão geral: só no Essencial, com evidência e sem resposta anterior.
 * A resposta fica em `storage` para não voltar a aparecer.
 */
export function renderEssentialGraduation({
  slot,
  essentialOn,
  state,
  storage,
  onShowFull,
  key = 'studytrack.essential.graduation',
}: {
  slot: HTMLElement | null;
  essentialOn: boolean;
  state: {
    studySessions?: Array<{ date?: string | null }>;
    questoes?: Array<{ date?: string | null; resolved?: number }>;
  };
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  onShowFull: () => void;
  key?: string;
}) {
  if (!slot) return;
  let answered: string | null = null;
  try {
    answered = storage?.getItem(key) ?? null;
  } catch {
    answered = null;
  }
  const evidence = essentialGraduation(state);
  if (!essentialOn || answered || !evidence.ready) {
    slot.replaceChildren();
    return;
  }
  const remember = (value: string) => {
    try {
      storage?.setItem(key, value);
    } catch {
      // Modo privado: o aviso volta na próxima visita.
    }
    slot.replaceChildren();
  };
  const doc = slot.ownerDocument;
  const box = doc.createElement('aside');
  box.className = 'essential-graduation';
  box.setAttribute('aria-label', 'Análises completas disponíveis');
  const text = doc.createElement('p');
  text.textContent = `Você já registrou ${evidence.days} dias de estudo e ${evidence.questions} questões. Tendências, mapa de lacunas e inteligência da prova já têm evidência para mostrar.`;
  const show = doc.createElement('button');
  show.type = 'button';
  show.className = 'btn small';
  show.textContent = 'Ver análises completas';
  show.addEventListener('click', () => {
    remember('full');
    onShowFull();
  });
  const stay = doc.createElement('button');
  stay.type = 'button';
  stay.className = 'btn ghost small';
  stay.textContent = 'Continuar só com o essencial';
  stay.addEventListener('click', () => remember('stay'));
  box.append(text, show, stay);
  slot.replaceChildren(box);
}

/** Abre a configuração da Central do Ciclo, que fica fechada até a pessoa pedir por ela. */
export function openCycleConfig(mount: ParentNode): void {
  mount
    .querySelector?.<HTMLElement>('.cycle-config > .ui-collapsible__trigger[aria-expanded="false"]')
    ?.click();
}
