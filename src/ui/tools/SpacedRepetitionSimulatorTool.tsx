import { useMemo, useState } from 'preact/hooks';
import {
  simulateSpacedRepetitionLoad,
  type SpacedDifficulty,
} from '../../domain/tools/free-tools-calc.js';
import {
  SM2_HANDOFF_PARAM,
  SM2_HANDOFF_STORAGE_KEY,
  serializeSm2Handoff,
} from '../../domain/tools/tool-handoffs.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';

const formatHours = (minutes: number) =>
  `${(minutes / 60).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;

export function SpacedRepetitionSimulatorTool() {
  const [newTopicsPerWeek, setNewTopicsPerWeek] = useState(6);
  const [minutesPerReview, setMinutesPerReview] = useState(12);
  const [weeks, setWeeks] = useState(12);
  const [difficulty, setDifficulty] = useState<SpacedDifficulty>('medio');

  const simulation = useMemo(
    () =>
      simulateSpacedRepetitionLoad({
        newTopicsPerWeek,
        minutesPerReview,
        weeks,
        difficulty,
      }),
    [newTopicsPerWeek, minutesPerReview, weeks, difficulty]
  );

  const maxReviews = Math.max(1, simulation.peakFixedReviews, simulation.peakSm2Reviews);

  return (
    <section class="tool-panel" aria-label="Simulador de carga de revisão espaçada">
      <div class="tool-grid">
        <InputField
          id="tool-sr-topics"
          type="number"
          min={1}
          max={30}
          step={1}
          label="Novos tópicos por semana"
          value={String(newTopicsPerWeek)}
          onInput={e =>
            setNewTopicsPerWeek(Number((e.currentTarget as HTMLInputElement).value) || 1)
          }
        />
        <InputField
          id="tool-sr-minutes"
          type="number"
          min={5}
          max={45}
          step={1}
          label="Minutos médios por revisão"
          value={String(minutesPerReview)}
          onInput={e =>
            setMinutesPerReview(Number((e.currentTarget as HTMLInputElement).value) || 5)
          }
        />
        <InputField
          id="tool-sr-weeks"
          type="number"
          min={4}
          max={24}
          step={1}
          label="Horizonte (semanas)"
          value={String(weeks)}
          onInput={e => setWeeks(Number((e.currentTarget as HTMLInputElement).value) || 4)}
        />
        <SelectField
          id="tool-sr-difficulty"
          label="Dificuldade média do edital"
          value={difficulty}
          onChange={e =>
            setDifficulty((e.currentTarget as HTMLSelectElement).value as SpacedDifficulty)
          }
          options={[
            { value: 'facil', label: 'Base forte (fácil)' },
            { value: 'medio', label: 'Equilibrada (média)' },
            { value: 'dificil', label: 'Matéria densa (difícil)' },
          ]}
        />
      </div>

      <div class="tool-results" aria-live="polite">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Carga total no SM-2</span>
            <strong class="tool-kpi-value" data-testid="sr-sm2-total">
              {simulation.totalSm2Reviews} revisões
            </strong>
            <span class="note">
              {formatHours(simulation.totalSm2Reviews * minutesPerReview)} no período
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Modelo fixo 24h/7d/30d</span>
            <strong class="tool-kpi-value">{simulation.totalFixedReviews} revisões</strong>
            <span class="note">
              Pico de {simulation.peakFixedReviews} rev ({formatHours(simulation.peakFixedMinutes)}
              /sem)
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Pico semanal no SM-2</span>
            <strong class="tool-kpi-value">{simulation.peakSm2Reviews} rev/sem</strong>
            <span class="note">
              {formatHours(simulation.peakSm2Minutes)}/sem ·{' '}
              {simulation.savedReviewsPercent >= 0
                ? `${simulation.savedReviewsPercent}% menos revisões`
                : 'reforço ativo nos tópicos difíceis'}
            </span>
          </div>
        </div>

        <p class="note">{simulation.verdict}</p>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Semana</th>
                <th scope="col" class="num">
                  Tópicos acum.
                </th>
                <th scope="col" class="num">
                  Fixo (24h/7d/30d)
                </th>
                <th scope="col" class="num">
                  SM-2 adaptativo
                </th>
                <th scope="col">Comparativo visual</th>
              </tr>
            </thead>
            <tbody>
              {simulation.weeks.map(row => (
                <tr key={row.week}>
                  <th scope="row">Sem {row.week}</th>
                  <td class="num">{row.cumulativeTopics}</td>
                  <td class="num">
                    {row.fixedReviews} ({formatHours(row.fixedMinutes)})
                  </td>
                  <td class="num">
                    {row.sm2Reviews} ({formatHours(row.sm2Minutes)})
                  </td>
                  <td>
                    <div class="sim-bar-group" aria-hidden="true">
                      <div class="sim-bar-track">
                        <span
                          class="sim-bar-fill sim-bar-fill--fixed"
                          style={`width:${Math.round((row.fixedReviews / maxReviews) * 100)}%`}
                        />
                      </div>
                      <div class="sim-bar-track">
                        <span
                          class="sim-bar-fill sim-bar-fill--sm2"
                          style={`width:${Math.round((row.sm2Reviews / maxReviews) * 100)}%`}
                        />
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="tool-actions">
          <button
            type="button"
            class="cta-accent"
            data-testid="sm2-open-in-app"
            onClick={() => {
              try {
                localStorage.setItem(
                  SM2_HANDOFF_STORAGE_KEY,
                  serializeSm2Handoff({
                    newTopicsPerWeek,
                    minutesPerReview,
                    weeks,
                    difficulty,
                    peakSm2Reviews: simulation.peakSm2Reviews,
                    savedReviewsPercent: simulation.savedReviewsPercent,
                  })
                );
              } catch {
                // Storage indisponível: app abre com mensagem neutra.
              }
              location.assign(`/app?${SM2_HANDOFF_PARAM}=1`);
            }}
          >
            Aplicar revisão SM-2 grátis no Extrato
          </button>
          <span class="note">Abre uma visão inicial no Extrato sem alterar dados salvos.</span>
        </div>
      </div>
    </section>
  );
}
