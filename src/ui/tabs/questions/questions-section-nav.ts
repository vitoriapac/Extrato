import { scrollBehavior } from '../../accessibility.js';
import { revealAdvanced } from '../../essential-mode.js';

export type QuestionsSectionKey = 'questoes' | 'simulados' | 'analises';

const SECTION_TARGETS: Record<QuestionsSectionKey, string> = {
  questoes: 'questoesSectionHeading',
  simulados: 'simuladosSectionHeading',
  analises: 'topicPerformanceCard',
};

const ORDER: readonly QuestionsSectionKey[] = ['questoes', 'simulados', 'analises'];

/**
 * Conecta navegação por teclado e ARIA `role="tab"` entre as sub-seções de Questões & Simulados.
 */
export function wireQuestionsSectionNav(
  doc: Document,
  onEnsureMainView?: () => void
): void {
  const tablist = doc.getElementById('questionsSectionTablist');
  if (!tablist || tablist.dataset.wired === 'true') return;
  tablist.dataset.wired = 'true';

  const getTabs = () =>
    Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"][data-questions-section]'));

  const activate = (key: QuestionsSectionKey, focusTab = false) => {
    onEnsureMainView?.();
    const tabs = getTabs();
    for (const tab of tabs) {
      const selected = tab.dataset.questionsSection === key;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle('active', selected);
      if (selected && focusTab) tab.focus();
    }
    const target = doc.getElementById(SECTION_TARGETS[key]);
    if (!target) return;
    // No modo essencial, Análises fica atrás de uma linha de bloqueio.
    if (target.dataset.advanced) revealAdvanced(target, false);
    if (key === 'analises' && target.tagName === 'DETAILS') {
      (target as HTMLDetailsElement).open = true;
    }
    target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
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
