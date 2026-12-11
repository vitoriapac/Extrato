import type { JSX } from 'preact';
import { Button } from '../../primitives/button.js';
import { Icon } from '../../primitives/icon.js';
import { InputField } from '../../primitives/input-field.js';
import type { RhythmGoalWarning } from '../../../application/goals/rhythm-goal-warning.js';

export interface SubjectGoalCardItem {
  id: string;
  name: string;
  achieved: number;
  target: number;
  percent: number;
  percentDisplay: number;
}

export function SubjectGoalsList({ items }: { items: SubjectGoalCardItem[] }): JSX.Element {
  if (items.length === 0) {
    return (
      <div class="upcoming-empty">
        Nenhuma meta por disciplina ainda. Escolha uma disciplina acima e adicione.
      </div>
    );
  }

  return (
    <>
      {items.map(item => (
        <div key={item.id} class="meta-card">
          <div class="meta-info">
            <div class="meta-name">{item.name}</div>
            <div class="meta-formula">Questões resolvidas nesta semana</div>
          </div>
          <div class="meta-progress-block">
            <div class="meta-progress-track">
              <div
                class={`meta-progress-fill ${item.percent >= 100 ? 'over' : ''}`.trim()}
                style={{ width: `${item.percentDisplay}%` }}
              />
            </div>
            <div class="meta-progress-label">
              <span>
                {item.achieved} / {item.target}
              </span>
              <span>{item.percent}% da meta</span>
            </div>
          </div>
          <div class="meta-inputs">
            <InputField
              label="Meta:"
              inline
              size="compact"
              type="number"
              min="1"
              value={item.target}
              data-delegated-blur={`updateMetaDisciplina('${item.id}', this.value)`}
            />
            <button
              type="button"
              class="icon-btn"
              data-delegated-click={`deleteMetaDisciplina('${item.id}')`}
              title="Remover meta"
              aria-label="Remover meta de questões"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

export interface GoalsPaceEstimateCardProps {
  status: 'sem-topicos' | 'completo' | 'sem-dados' | 'ativo';
  remaining?: number;
  rateLabel?: string;
  daysNeeded?: number;
  finishDateLabel?: string;
  comparative?: 'no-prazo' | 'atrasado' | 'sem-data';
  slackOrDelayDays?: number;
  warning?: RhythmGoalWarning | null;
  goalFormatted?: string;
  neededFormatted?: string;
  burnupHtml?: string;
}

export function GoalsPaceEstimateCard({
  status,
  remaining = 0,
  rateLabel = '',
  daysNeeded = 0,
  finishDateLabel = '',
  comparative = 'sem-data',
  slackOrDelayDays = 0,
  warning = null,
  goalFormatted = '',
  neededFormatted = '',
  burnupHtml = '',
}: GoalsPaceEstimateCardProps): JSX.Element {
  if (status === 'sem-topicos') {
    return (
      <div class="upcoming-empty">
        Adicione disciplinas e tópicos para ver a estimativa de ritmo aqui.
      </div>
    );
  }
  if (status === 'completo') {
    return (
      <div class="pace-block">
        <div class="pace-status ok">Todos os tópicos cadastrados foram concluídos.</div>
      </div>
    );
  }
  if (status === 'sem-dados') {
    return (
      <div class="pace-block">
        <div class="pace-line">
          {remaining === 1 ? 'Falta' : 'Faltam'} <strong>{remaining}</strong> tópico
          {remaining === 1 ? '' : 's'} para concluir o plano.
        </div>
        <div class="pace-status neutral">
          Ainda sem tópicos concluídos nos últimos 14 dias — sem dados suficientes para estimar o
          ritmo.
        </div>
        {burnupHtml && <div dangerouslySetInnerHTML={{ __html: burnupHtml }} />}
      </div>
    );
  }

  return (
    <div class="pace-block">
      <div class="pace-line">
        Nos últimos 14 dias você concluiu em média <strong>{rateLabel}</strong>.
      </div>
      <div class="pace-line">
        Faltam <strong>{remaining}</strong> tópico{remaining === 1 ? '' : 's'} — no ritmo atual,
        você termina em{' '}
        <strong>
          {daysNeeded} dia{daysNeeded === 1 ? '' : 's'}
        </strong>{' '}
        ({finishDateLabel}).
      </div>

      {comparative === 'no-prazo' ? (
        <div class="pace-status ok">
          <Icon name="circle-check" size={14} class="inline-block align-middle mr-1" />
          No ritmo atual, você termina com {slackOrDelayDays} dia
          {slackOrDelayDays === 1 ? '' : 's'} de folga antes da prova.
        </div>
      ) : comparative === 'atrasado' ? (
        <div class="pace-status warn">
          <Icon name="alert-triangle" size={14} class="inline-block align-middle mr-1" />
          No ritmo atual, você terminaria {slackOrDelayDays} dia
          {slackOrDelayDays === 1 ? '' : 's'} depois da prova. Considere acelerar ou rever o plano.
        </div>
      ) : (
        <div class="pace-status neutral">
          Defina a data da prova na Visão geral para comparar com o prazo.
        </div>
      )}

      {warning && (
        <div class="pace-next" role="note">
          <p>
            {warning.kind === 'goal-below' ? (
              <>
                Sua meta é de <strong>{goalFormatted}</strong> tópicos por semana; para chegar à
                prova são necessários <strong>{neededFormatted}</strong>.
              </>
            ) : (
              'No ritmo atual você termina depois da prova. Aumente a meta de tópicos ou veja o efeito de estudar mais.'
            )}
          </p>
          <div class="pace-next__actions">
            <Button variant="tertiary" data-delegated-click="openGoalsAdjust()">
              Ajustar meta
            </Button>
            <Button variant="tertiary" data-delegated-click="openWhatIfSimulator()">
              Simular &quot;E se?&quot;
            </Button>
          </div>
        </div>
      )}

      {burnupHtml && <div dangerouslySetInnerHTML={{ __html: burnupHtml }} />}
    </div>
  );
}
