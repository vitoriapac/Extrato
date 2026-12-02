import type { JSX } from 'preact';
import { Button } from '../../primitives/button.js';
import { Icon } from '../../primitives/icon.js';
import { buildReviewRedistribution } from '../../../application/reviews/redistribute-overdue-reviews.js';

type ReviewRedistributionPlan = ReturnType<typeof buildReviewRedistribution>;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface ReviewRedistributionPanelProps {
  lastRedistributionCount: number;
  overdueCount: number;
  minutesPerReview: number;
  preview: ReviewRedistributionPlan | null;
  formatDatePt: (date: string) => string;
}

export function ReviewRedistributionPanel({
  lastRedistributionCount,
  overdueCount,
  minutesPerReview,
  preview,
  formatDatePt,
}: ReviewRedistributionPanelProps): JSX.Element {
  if (!preview) {
    return (
      <>
        {lastRedistributionCount > 0 && (
          <p class="review-redistribution__done" role="status">
            {plural(lastRedistributionCount, 'revisão redistribuída', 'revisões redistribuídas')}.{' '}
            <Button variant="ghost" size="small" data-review-redistribute-undo>
              <Icon name="arrow-back-up" size={14} class="icon-inline" />
              Desfazer
            </Button>
          </p>
        )}
        {overdueCount > 0 && (
          <Button
            variant="tonal"
            size="small"
            data-review-redistribute
            title="Só as revisões atrasadas são redistribuídas; as tarefas atrasadas ficam como estão."
          >
            <Icon name="arrows-shuffle" size={14} class="icon-inline" />
            Redistribuir {plural(overdueCount, 'revisão atrasada', 'revisões atrasadas')}
          </Button>
        )}
      </>
    );
  }

  return (
    <section class="review-redistribution" aria-labelledby="reviewRedistributionTitle">
      <h3 id="reviewRedistributionTitle" tabIndex={-1}>
        Prévia da redistribuição
      </h3>
      {!preview.hasCapacity ? (
        <p>
          Não há disponibilidade nos próximos 14 dias. Defina as horas por dia em Planejamento para
          redistribuir.
        </p>
      ) : (
        <>
          <p>
            {plural(preview.moves.length, 'revisão vai', 'revisões vão')} para{' '}
            {plural(preview.days.length, 'dia', 'dias')}, sem passar da capacidade de cada um (
            {minutesPerReview} min por revisão).
            {preview.unplaced.length > 0 &&
              ` ${plural(preview.unplaced.length, 'revisão continua atrasada', 'revisões continuam atrasadas')}: não há vaga nos próximos 14 dias.`}
          </p>
          <ul class="review-redistribution__days">
            {preview.days.map(day => (
              <li key={day.date}>
                <strong>{formatDatePt(day.date)}</strong> +{day.after - day.before} · {day.after}{' '}
                de {day.capacity} revisões
              </li>
            ))}
          </ul>
        </>
      )}
      <p class="analytics-note">Nada foi alterado ainda. Dias sem estudo ficam de fora.</p>
      <div class="action-group">
        {preview.moves.length > 0 && (
          <Button size="small" data-review-redistribute-confirm>
            Confirmar redistribuição
          </Button>
        )}
        <Button variant="ghost" size="small" data-review-redistribute-cancel>
          Cancelar
        </Button>
      </div>
    </section>
  );
}
