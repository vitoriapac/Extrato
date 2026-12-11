import { scrollBehavior } from '../../accessibility.js';
import { revealAdvanced } from '../../essential-mode.js';

export type QuestionsSectionKey = 'questoes' | 'simulados' | 'analises';

const SECTION_TARGETS: Record<QuestionsSectionKey, string> = {
  questoes: 'questoesSectionHeading',
  simulados: 'simuladosSectionHeading',
  analises: 'topicPerformanceCard',
};

const ORDER: readonly QuestionsSectionKey[] = ['questoes', 'simulados', 'analises'];

/** Mostra uma seção de Questões & Simulados e esconde as outras. */
export function showQuestionsSection(
  doc: Document | null | undefined,
  key: QuestionsSectionKey
): void {
  doc?.querySelectorAll?.<HTMLElement>('#panel-questoes [data-questions-part]').forEach(part => {
    part.hidden = part.dataset.questionsPart !== key;
  });
  doc
    ?.querySelectorAll?.<HTMLButtonElement>('#questionsSectionTablist [data-questions-section]')
    .forEach(tab => {
      const selected = tab.dataset.questionsSection === key;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle('active', selected);
    });
}

/**
 * Conecta navegação por teclado e ARIA `role="tab"` entre as sub-seções de Questões & Simulados.
 */
export function wireQuestionsSectionNav(doc: Document, onEnsureMainView?: () => void): void {
  const tablist = doc.getElementById('questionsSectionTablist');
  if (!tablist || tablist.dataset.wired === 'true') return;
  tablist.dataset.wired = 'true';

  const activate = (key: QuestionsSectionKey, focusTab = false) => {
    onEnsureMainView?.();
    showQuestionsSection(doc, key);
    if (focusTab) doc.getElementById(`questionsSubtab-${key}`)?.focus();
    const target = doc.getElementById(SECTION_TARGETS[key]);
    if (!target) return;
    // No modo essencial, Análises fica atrás de uma linha de bloqueio.
    if (target.dataset.advanced) revealAdvanced(target, false);
    if (key === 'analises' && target.tagName === 'DETAILS') {
      (target as HTMLDetailsElement).open = true;
    }
    target.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
  };

  tablist.addEventListener('click', event => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[role="tab"][data-questions-section]'
    );
    const key = button?.dataset.questionsSection as QuestionsSectionKey | undefined;
    if (key && SECTION_TARGETS[key]) activate(key, false);
  });

  tablist.addEventListener('keydown', event => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const current = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[role="tab"][data-questions-section]'
    );
    const key = current?.dataset.questionsSection as QuestionsSectionKey | undefined;
    if (!key) return;
    event.preventDefault();
    const index = ORDER.indexOf(key);
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? ORDER.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + ORDER.length) % ORDER.length;
    activate(ORDER[nextIndex], true);
  });
}
