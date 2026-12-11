import { useEffect, useMemo, useState } from 'preact/hooks';
import { buildErrorNotebookSheetModel } from '../../domain/tools/free-tools-calc.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import { findEditalPresetFromSearch, type ExamWeightPreset } from './tool-types.js';

const ROW_COUNT_OPTIONS = [
  { value: '8', label: '8 linhas por folha (espaço amplo)' },
  { value: '10', label: '10 linhas por folha (padrão)' },
  { value: '12', label: '12 linhas por folha (compacto)' },
  { value: '15', label: '15 linhas por folha (máximo)' },
];

export interface ErrorNotebookSheetToolProps {
  examPresets?: ExamWeightPreset[];
}

export function ErrorNotebookSheetTool({ examPresets = [] }: ErrorNotebookSheetToolProps) {
  const [selectedPresetId, setSelectedPresetId] = useState('custom');
  const [examTitle, setExamTitle] = useState('Caderno de Erros — Preparação 2026');
  const [subjectsText, setSubjectsText] = useState(
    'Língua Portuguesa, Direito Constitucional, Direito Administrativo, Raciocínio Lógico'
  );
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [includeLegend, setIncludeLegend] = useState(true);

  const presetOptions = useMemo(
    () => [
      { value: 'custom', label: 'Personalizado' },
      ...examPresets.map(preset => ({
        value: preset.id,
        label: preset.title,
      })),
    ],
    [examPresets]
  );

  const model = useMemo(
    () =>
      buildErrorNotebookSheetModel({
        examTitle,
        subjects: subjectsText.split(','),
        rowsPerPage,
        includeLegend,
      }),
    [examTitle, subjectsText, rowsPerPage, includeLegend]
  );

  function handlePresetChange(nextId: string) {
    setSelectedPresetId(nextId);
    const found = examPresets.find(item => item.id === nextId);
    if (found) {
      setExamTitle(`Caderno de Erros — ${found.title}`);
      setSubjectsText(found.distribution.map(item => item.name).join(', '));
    }
  }

  useEffect(() => {
    const found = findEditalPresetFromSearch(location.search, examPresets);
    if (!found) return;
    setSelectedPresetId(found.id);
    setExamTitle(`Caderno de Erros — ${found.title}`);
    setSubjectsText(found.distribution.map(item => item.name).join(', '));
  }, [examPresets]);

  return (
    <section class="tool-panel" aria-label="Gerador de folha de caderno de erros para imprimir">
      <div class="no-print">
        <div class="tool-grid">
          <SelectField
            id="sheet-preset"
            label="Carregar matérias de um edital (opcional)"
            options={presetOptions}
            value={selectedPresetId}
            onChange={e => handlePresetChange((e.currentTarget as HTMLSelectElement).value)}
          />
          <SelectField
            id="sheet-rows"
            label="Linhas na folha A4"
            options={ROW_COUNT_OPTIONS}
            value={String(rowsPerPage)}
            onChange={e =>
              setRowsPerPage(Number((e.currentTarget as HTMLSelectElement).value) || 10)
            }
          />
          <InputField
            id="sheet-title"
            label="Título do cabeçalho"
            value={examTitle}
            onInput={e => setExamTitle((e.currentTarget as HTMLInputElement).value)}
          />
          <InputField
            id="sheet-subjects"
            label="Disciplinas (separadas por vírgula)"
            value={subjectsText}
            onInput={e => setSubjectsText((e.currentTarget as HTMLInputElement).value)}
          />
        </div>

        <label class="tool-checkbox" for="sheet-legend">
          <input
            id="sheet-legend"
            type="checkbox"
            checked={includeLegend}
            onChange={e => setIncludeLegend((e.currentTarget as HTMLInputElement).checked)}
          />
          <span>Incluir legenda rápida de causas de erro no rodapé da folha</span>
        </label>

        <div class="tool-actions">
          <button
            type="button"
            class="cta-accent"
            onClick={() => {
              if (typeof window !== 'undefined' && typeof window.print === 'function') {
                window.print();
              }
            }}
          >
            Imprimir / Salvar PDF A4
          </button>
        </div>
      </div>

      <div class="print-sheet" aria-live="polite">
        <header class="print-sheet-head">
          <div>
            <strong class="print-sheet-title" data-testid="sheet-title-preview">
              {model.examTitle}
            </strong>
            <p class="note">Disciplinas: {model.subjectsLabel}</p>
          </div>
          <span class="note">Extrato de Estudos · Folha A4</span>
        </header>

        <table class="print-sheet-table">
          <thead>
            <tr>
              <th scope="col" class="num">
                #
              </th>
              <th scope="col">Data</th>
              <th scope="col">Matéria / Tópico</th>
              <th scope="col">Causa</th>
              <th scope="col">Regra exata ou armadilha (1 frase)</th>
              <th scope="col" class="num">
                Reteste
              </th>
            </tr>
          </thead>
          <tbody>
            {model.rows.map(row => (
              <tr key={row.number}>
                <td class="num">{row.number}</td>
                <td>__/__</td>
                <td>{row.subjectHint}</td>
                <td>[ ]T [ ]L [ ]P [ ]D</td>
                <td class="print-sheet-rule-col">&nbsp;</td>
                <td class="num">[ ]</td>
              </tr>
            ))}
          </tbody>
        </table>

        {model.includeLegend ? (
          <p class="note print-sheet-legend">Legenda: {model.legendItems.join(' · ')}</p>
        ) : null}
      </div>
    </section>
  );
}
