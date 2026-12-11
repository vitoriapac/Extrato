import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  type WeightedDisciplineInput,
  calculateWeightedExamScore,
} from '../../domain/tools/free-tools-calc.js';
import {
  EXAM_WEIGHT_HANDOFF_PARAM,
  EXAM_WEIGHT_HANDOFF_STORAGE_KEY,
  serializeExamWeightHandoff,
} from '../../domain/tools/tool-handoffs.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import { findEditalPresetFromSearch, type ExamWeightPreset } from './tool-types.js';

const CUSTOM_DISCIPLINES: WeightedDisciplineInput[] = [
  {
    name: 'Conhecimentos Básicos (Português / RLM)',
    questions: 30,
    questionWeight: 1,
    accuracyPercent: 72,
  },
  {
    name: 'Conhecimentos Específicos (Peso 2)',
    questions: 40,
    questionWeight: 2,
    accuracyPercent: 65,
  },
  { name: 'Legislação / Atualidades', questions: 10, questionWeight: 1, accuracyPercent: 80 },
];

export interface ExamWeightCalculatorToolProps {
  examPresets?: ExamWeightPreset[];
}

export function ExamWeightCalculatorTool({ examPresets = [] }: ExamWeightCalculatorToolProps) {
  const initialPreset = examPresets[0];
  const [selectedPresetId, setSelectedPresetId] = useState(
    initialPreset ? initialPreset.id : 'custom'
  );
  const [rows, setRows] = useState<WeightedDisciplineInput[]>(() =>
    initialPreset
      ? initialPreset.distribution.map(item => ({
          name: item.name,
          questions: item.questions,
          questionWeight: item.questionWeight,
          accuracyPercent: 70,
        }))
      : CUSTOM_DISCIPLINES
  );

  const presetOptions = useMemo(
    () => [
      ...examPresets.map(preset => ({
        value: preset.id,
        label: `${preset.title} (${preset.totalQuestions}q)`,
      })),
      { value: 'custom', label: 'Modelo personalizado' },
    ],
    [examPresets]
  );

  const result = useMemo(() => calculateWeightedExamScore(rows), [rows]);

  useEffect(() => {
    const found = findEditalPresetFromSearch(location.search, examPresets);
    if (!found) return;
    setSelectedPresetId(found.id);
    setRows(
      found.distribution.map(item => ({
        name: item.name,
        questions: item.questions,
        questionWeight: item.questionWeight,
        accuracyPercent: 70,
      }))
    );
  }, [examPresets]);

  function handlePresetChange(nextId: string) {
    setSelectedPresetId(nextId);
    const found = examPresets.find(item => item.id === nextId);
    if (found) {
      setRows(
        found.distribution.map(item => ({
          name: item.name,
          questions: item.questions,
          questionWeight: item.questionWeight,
          accuracyPercent: 70,
        }))
      );
    } else {
      setRows(CUSTOM_DISCIPLINES);
    }
  }

  function updateRow(index: number, patch: Partial<WeightedDisciplineInput>) {
    setRows(prev => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  const activePreset = examPresets.find(item => item.id === selectedPresetId) || null;

  return (
    <section class="tool-panel" aria-label="Calculadora de nota ponderada por peso do edital">
      <div class="tool-grid">
        <SelectField
          id="weight-exam-preset"
          label="Escolha um edital publicado ou modelo livre"
          options={presetOptions}
          value={selectedPresetId}
          onChange={e => handlePresetChange((e.currentTarget as HTMLSelectElement).value)}
        />
      </div>

      {activePreset?.scoringNote ? <p class="note">{activePreset.scoringNote}</p> : null}

      <div class="tool-subject-list">
        {rows.map((row, index) => (
          <div class="tool-subject-row" key={`${selectedPresetId}-${index}`}>
            <InputField
              id={`weight-name-${index}`}
              label={`Bloco / Matéria ${index + 1}`}
              value={row.name}
              onInput={e => updateRow(index, { name: (e.currentTarget as HTMLInputElement).value })}
            />
            <InputField
              id={`weight-q-${index}`}
              type="number"
              min={1}
              max={300}
              label="Questões"
              value={String(row.questions)}
              onInput={e =>
                updateRow(index, {
                  questions: Number((e.currentTarget as HTMLInputElement).value) || 1,
                })
              }
            />
            <InputField
              id={`weight-w-${index}`}
              type="number"
              min={0.5}
              max={10}
              step={0.5}
              label="Peso"
              value={String(row.questionWeight)}
              onInput={e =>
                updateRow(index, {
                  questionWeight: Number((e.currentTarget as HTMLInputElement).value) || 1,
                })
              }
            />
            <InputField
              id={`weight-acc-${index}`}
              type="number"
              min={0}
              max={100}
              step={1}
              label="Seu acerto (%)"
              value={String(row.accuracyPercent)}
              onInput={e =>
                updateRow(index, {
                  accuracyPercent: Number((e.currentTarget as HTMLInputElement).value) || 0,
                })
              }
            />
          </div>
        ))}
      </div>

      <div class="tool-results" aria-live="polite">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Nota ponderada simulada</span>
            <strong class="tool-kpi-value" data-testid="weighted-points-earned">
              {result.weightedPointsEarned.toLocaleString('pt-BR')} /{' '}
              {result.weightedMaxPoints.toLocaleString('pt-BR')}
            </strong>
            <span class="note">
              {result.weightedAccuracyPercent.toLocaleString('pt-BR')}% dos pontos possíveis
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Acerto bruto em questões</span>
            <strong class="tool-kpi-value">
              {result.rawAccuracyPercent.toLocaleString('pt-BR')}%
            </strong>
            <span class="note">
              {result.estimatedCorrectTotal.toLocaleString('pt-BR')} de {result.totalQuestions}{' '}
              questões
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Maior retorno por +10 p.p.</span>
            <strong class="tool-kpi-value">
              {result.topLeverageSubject || 'Meta máxima atingida'}
            </strong>
            <span class="note">Onde estudar gera mais pontos extras</span>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Matéria / Bloco</th>
                <th scope="col" class="num">
                  Fatia da prova
                </th>
                <th scope="col" class="num">
                  Pontos obtidos
                </th>
                <th scope="col" class="num">
                  +10 p.p. rende
                </th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map(row => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td class="num">{row.shareOfTotalPoints.toLocaleString('pt-BR')}%</td>
                  <td class="num">
                    {row.pointsEarned.toLocaleString('pt-BR')} /{' '}
                    {row.maxPoints.toLocaleString('pt-BR')}
                  </td>
                  <td class="num">+{row.marginalGain10pp.toLocaleString('pt-BR')} pts</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="tool-actions">
          <button
            type="button"
            class="cta-accent"
            data-testid="weights-open-in-app"
            onClick={() => {
              try {
                localStorage.setItem(
                  EXAM_WEIGHT_HANDOFF_STORAGE_KEY,
                  serializeExamWeightHandoff({
                    presetId: activePreset?.id || null,
                    examTitle: activePreset?.title || 'Distribuição simulada',
                    rows: rows.map(r => ({
                      name: r.name,
                      questions: r.questions,
                      questionWeight: r.questionWeight,
                    })),
                  })
                );
              } catch {
                // Storage indisponível: segue sem mutação.
              }
              location.assign(`/app?${EXAM_WEIGHT_HANDOFF_PARAM}=1`);
            }}
          >
            Levar pesos simulados para o Extrato
          </button>
          {activePreset ? (
            <a class="cta-secondary" href={`/app?edital=${activePreset.id}`}>
              Importar {activePreset.title} grátis no Extrato
            </a>
          ) : null}
          <span class="note">Abre uma prévia no app. Nada é salvo até você confirmar.</span>
        </div>
      </div>
    </section>
  );
}
