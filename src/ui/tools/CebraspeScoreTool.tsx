import { useMemo, useState } from 'preact/hooks';
import { calculateCebraspeNetScore } from '../../domain/tools/free-tools-calc.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';

const PENALTY_OPTIONS = [
  { value: '1', label: 'Padrão Cebraspe (1 errada anula 1 certa)' },
  { value: '0.5', label: 'Penalidade 0,5 (2 erradas anulam 1 certa)' },
];

export function CebraspeScoreTool() {
  const [totalItems, setTotalItems] = useState(120);
  const [correct, setCorrect] = useState(74);
  const [wrong, setWrong] = useState(26);
  const [penaltyRatio, setPenaltyRatio] = useState(1);
  const [doubtItems, setDoubtItems] = useState(12);
  const [estimatedDoubtAccuracy, setEstimatedDoubtAccuracy] = useState(60);

  const result = useMemo(
    () =>
      calculateCebraspeNetScore({
        totalItems,
        correct,
        wrong,
        penaltyRatio,
        doubtItems,
        estimatedDoubtAccuracy,
      }),
    [totalItems, correct, wrong, penaltyRatio, doubtItems, estimatedDoubtAccuracy]
  );

  const verdictLabel =
    result.verdict === 'responder'
      ? 'Matematicamente compensa responder'
      : result.verdict === 'deixar_em_branco'
        ? 'Melhor deixar em branco'
        : 'Empate estatístico';

  const verdictBadgeClass =
    result.verdict === 'responder'
      ? 'tool-badge tool-badge--good'
      : result.verdict === 'deixar_em_branco'
        ? 'tool-badge tool-badge--danger'
        : 'tool-badge tool-badge--warn';

  return (
    <section class="tool-panel" aria-label="Calculadora de nota líquida Cebraspe">
      <div class="tool-grid">
        <InputField
          id="cebraspe-total"
          type="number"
          min={1}
          max={500}
          label="Total de itens da prova"
          value={String(totalItems)}
          onInput={e => setTotalItems(Number((e.currentTarget as HTMLInputElement).value) || 1)}
        />
        <InputField
          id="cebraspe-correct"
          type="number"
          min={0}
          max={500}
          label="Itens certos (garantidos)"
          value={String(correct)}
          onInput={e => setCorrect(Number((e.currentTarget as HTMLInputElement).value) || 0)}
        />
        <InputField
          id="cebraspe-wrong"
          type="number"
          min={0}
          max={500}
          label="Itens errados"
          value={String(wrong)}
          onInput={e => setWrong(Number((e.currentTarget as HTMLInputElement).value) || 0)}
        />
        <SelectField
          id="cebraspe-penalty"
          label="Regra de penalidade do edital"
          options={PENALTY_OPTIONS}
          value={String(penaltyRatio)}
          onChange={e => setPenaltyRatio(Number((e.currentTarget as HTMLSelectElement).value) || 1)}
        />
        <InputField
          id="cebraspe-doubt"
          type="number"
          min={0}
          max={result.blank}
          label="Itens em dúvida para simular chute"
          value={String(doubtItems)}
          onInput={e => setDoubtItems(Number((e.currentTarget as HTMLInputElement).value) || 0)}
        />
        <div class="ui-select-field">
          <label for="cebraspe-confidence" class="ui-select-field__label">
            Sua chance estimada de acerto nas dúvidas: <strong>{estimatedDoubtAccuracy}%</strong>
          </label>
          <input
            id="cebraspe-confidence"
            type="range"
            min={10}
            max={90}
            step={5}
            value={estimatedDoubtAccuracy}
            onInput={e =>
              setEstimatedDoubtAccuracy(Number((e.currentTarget as HTMLInputElement).value) || 50)
            }
          />
          <span class="ui-select-field__hint">
            Ponto de equilíbrio nesta prova: {result.breakEvenPercent.toLocaleString('pt-BR')}%
          </span>
        </div>
      </div>

      <div class="tool-results" aria-live="polite">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Nota líquida atual</span>
            <strong class="tool-kpi-value" data-testid="cebraspe-net-score">
              {result.netScore.toLocaleString('pt-BR')} pts
            </strong>
            <span class="note">
              {result.netPercent.toLocaleString('pt-BR')}% da prova · {result.blank} em branco
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Impacto esperado das dúvidas</span>
            <strong class="tool-kpi-value">
              {result.expectedDoubtDelta >= 0 ? '+' : ''}
              {result.expectedDoubtDelta.toLocaleString('pt-BR')} pts
            </strong>
            <span class="note">
              {result.blank === 0
                ? 'Não há itens em branco para simular'
                : `${result.doubtItems} em dúvida · nota projetada: ${result.projectedNetScore.toLocaleString('pt-BR')} pts`}
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Decisão estatística</span>
            <span class={verdictBadgeClass}>{verdictLabel}</span>
            <span class="note">
              Acima de {result.breakEvenPercent.toLocaleString('pt-BR')}% o saldo esperado é
              positivo
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
