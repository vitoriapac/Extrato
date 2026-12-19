import { isFirstRun } from '../../application/onboarding/build-first-steps-mission.js';

type DataState = Parameters<typeof isFirstRun>[0] & { simulados?: unknown[] | null };

/** Marcas no body para o CSS esconder blocos que ainda não têm o que mostrar. */
export function syncDataBodyClasses(body: HTMLElement | null | undefined, state: DataState): void {
  if (!body?.classList) return;
  // Primeiro acesso: o CSS esconde blocos vazios e adia o aviso de métricas até existir um plano.
  body.classList.toggle('is-first-run', isFirstRun(state));
  // Sem questões nem simulados, nota, saúde do edital e curva de acertos só mostrariam traços.
  body.classList.toggle('has-no-questions', !state.questoes?.length && !state.simulados?.length);
  body.classList.toggle('has-no-history', !state.studySessions?.length && !state.questoes?.length);
  // Iniciante (menos de 10 sessões, o mesmo corte das dicas das abas): esconde atalhos e enfeites avançados.
  body.classList.toggle('is-beginner', (state.studySessions?.length || 0) < 10);
}
