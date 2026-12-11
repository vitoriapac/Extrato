import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  type CycleSubjectInput,
  generateWeightedStudyCycle,
} from '../../domain/tools/free-tools-calc.js';
import {
  CYCLE_HANDOFF_PARAM,
  CYCLE_HANDOFF_STORAGE_KEY,
  serializeCycleHandoff,
} from '../../domain/tools/cycle-handoff.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import { findEditalPresetFromSearch, type ExamWeightPreset } from './tool-types.js';

export interface StudyCycleGeneratorToolProps {
  examPresets?: ExamWeightPreset[];
}

const DEFAULT_SUBJECTS: CycleSubjectInput[] = [
  { name: 'Língua Portuguesa', weight: 25, difficulty: 2 },
  { name: 'Direito Constitucional', weight: 20, difficulty: 1 },
  { name: 'Direito Administrativo', weight: 25, difficulty: 3 },
  { name: 'Raciocínio Lógico', weight: 15, difficulty: 3 },
  { name: 'Informática', weight: 15, difficulty: 2 },
];

const BLOCK_OPTIONS = [
  { value: '45', label: '45 minutos' },
  { value: '50', label: '50 minutos' },
  { value: '60', label: '60 minutos' },
  { value: '75', label: '75 minutos' },
  { value: '90', label: '90 minutos' },
];

const DIFFICULTY_OPTIONS = [
  { value: '1', label: 'Leve (0,85x)' },
  { value: '2', label: 'Média (1,0x)' },
  { value: '3', label: 'Alta (1,25x)' },
];

const fmt = (n: number) => n.toLocaleString('pt-BR');

function openCycleInApp(blockMinutes: number, sequence: readonly string[]) {
  try {
    localStorage.setItem(
      CYCLE_HANDOFF_STORAGE_KEY,
      serializeCycleHandoff(blockMinutes, sequence, Date.now())
    );
  } catch {
    // Sem storage (modo privado restrito): o app abre e avisa que não encontrou o ciclo.
  }
  location.assign(`/app?${CYCLE_HANDOFF_PARAM}=1`);
}

function cycleDurationNote(
  cycleHours: number,
  weeksPerCycle: number,
  blockMinutes: number
): string {
  const base = `Volta de ${fmt(cycleHours)} h (blocos de ${blockMinutes} min)`;
  if (weeksPerCycle <= 1) return `${base} · cabe na semana`;
  return `${base} · fecha em ${fmt(weeksPerCycle)} semanas; reduza os blocos para caber em uma`;
}

export function StudyCycleGeneratorTool({ examPresets = [] }: StudyCycleGeneratorToolProps) {
  const [weeklyHours, setWeeklyHours] = useState(18);
  const [blockMinutes, setBlockMinutes] = useState(60);
  const [selectedPresetId, setSelectedPresetId] = useState('custom');
  const [subjects, setSubjects] = useState<CycleSubjectInput[]>(DEFAULT_SUBJECTS);

  const presetOptions = useMemo(
    () => [
      { value: 'custom', label: 'Personalizado' },
      ...examPresets.map(preset => ({
        value: preset.id,
        label: `${preset.title} (${preset.totalQuestions}q)`,
      })),
    ],
    [examPresets]
  );

  function applyPreset(preset: ExamWeightPreset) {
    setSelectedPresetId(preset.id);
    setSubjects(
      preset.distribution.map(row => ({
        name: row.name,
        weight: Math.max(1, Math.round(row.points || row.questions || 1)),
        difficulty: 2,
      }))
    );
  }

  function handlePresetChange(nextId: string) {
    setSelectedPresetId(nextId);
    const found = examPresets.find(item => item.id === nextId);
    if (found) {
      applyPreset(found);
    } else {
      setSubjects(DEFAULT_SUBJECTS);
    }
  }

  // ?horas=15 (guias) e ?edital=<id> (editais) lidos após montar para não divergir do HTML SSR.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const hours = Number(params.get('horas'));
    if (Number.isFinite(hours) && hours >= 1 && hours <= 80) setWeeklyHours(hours);
    const preset = findEditalPresetFromSearch(location.search, examPresets);
    if (preset) applyPreset(preset);
  }, [examPresets]);

  const cycle = useMemo(
    () => generateWeightedStudyCycle({ weeklyHours, blockMinutes, subjects }),
    [weeklyHours, blockMinutes, subjects]
  );

  function updateSubject(index: number, patch: Partial<CycleSubjectInput>) {
    setSubjects(prev => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addSubject() {
    setSubjects(prev => [
      ...prev,
      { name: `Disciplina ${prev.length + 1}`, weight: 15, difficulty: 2 },
    ]);
  }

  function removeSubject(index: number) {
    if (subjects.length <= 1) return;
    setSubjects(prev => prev.filter((_, i) => i !== index));
  }

  return (
    <section class="tool-panel" aria-label="Gerador de ciclo de estudos por peso">
      <div class="tool-grid">
        {examPresets.length > 0 && (
          <SelectField
            id="tool-cycle-preset"
            label="Carregar matérias de um edital (opcional)"
            options={presetOptions}
            value={selectedPresetId}
            onChange={e => handlePresetChange((e.currentTarget as HTMLSelectElement).value)}
          />
        )}
        <InputField
          id="tool-cycle-hours"
          type="number"
          min={2}
          max={80}
          step={1}
          label="Horas semanais disponíveis"
          value={String(weeklyHours)}
          onInput={e => setWeeklyHours(Number((e.currentTarget as HTMLInputElement).value) || 1)}
        />
        <SelectField
          id="tool-cycle-block"
          label="Duração de cada bloco"
          options={BLOCK_OPTIONS}
          value={String(blockMinutes)}
          onChange={e =>
            setBlockMinutes(Number((e.currentTarget as HTMLSelectElement).value) || 60)
          }
        />
      </div>

      <div class="tool-subject-list">
        {subjects.map((subject, index) => (
          <div class="tool-subject-row" key={index}>
            <InputField
              id={`cycle-subj-name-${index}`}
              label={`Disciplina ${index + 1}`}
              value={subject.name}
              onInput={e =>
                updateSubject(index, { name: (e.currentTarget as HTMLInputElement).value })
              }
            />
            <InputField
              id={`cycle-subj-weight-${index}`}
              type="number"
              min={1}
              max={100}
              step={1}
              label="Peso / pontos"
              value={String(subject.weight)}
              onInput={e =>
                updateSubject(index, {
                  weight: Number((e.currentTarget as HTMLInputElement).value) || 1,
                })
              }
            />
            <SelectField
              id={`cycle-subj-diff-${index}`}
              label="Dificuldade"
              options={DIFFICULTY_OPTIONS}
              value={String(subject.difficulty)}
              onChange={e =>
                updateSubject(index, {
                  difficulty: (Number((e.currentTarget as HTMLSelectElement).value) || 2) as
                    1 | 2 | 3,
                })
              }
            />
            <div class="tool-subject-remove">
              <button
                type="button"
                class="tool-btn-secondary"
                disabled={subjects.length <= 1}
                aria-label={`Remover ${subject.name || `disciplina ${index + 1}`}`}
                onClick={() => removeSubject(index)}
              >
                Remover
              </button>
            </div>
          </div>
        ))}
      </div>

      <div class="tool-actions">
        <button type="button" class="tool-btn-secondary" onClick={addSubject}>
          Adicionar disciplina
        </button>
      </div>

      <div class="tool-results" aria-live="polite">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Blocos por volta completa</span>
            <strong class="tool-kpi-value" data-testid="cycle-total-blocks">
              {cycle.totalBlocks} blocos
            </strong>
            <span class="note" data-testid="cycle-duration">
              {cycleDurationNote(cycle.cycleHours, cycle.weeksPerCycle, cycle.blockMinutes)}
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Matérias no ciclo</span>
            <strong class="tool-kpi-value">{cycle.allocations.length}</strong>
            <span class="note">Ponderadas por peso × dificuldade</span>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Disciplina</th>
                <th scope="col" class="num">
                  % do ciclo
                </th>
                <th scope="col" class="num">
                  Blocos / volta
                </th>
                <th scope="col" class="num">
                  Horas / volta
                </th>
              </tr>
            </thead>
            <tbody>
              {cycle.allocations.map(item => (
                <tr key={item.name}>
                  <th scope="row">{item.name}</th>
                  <td class="num">{item.sharePercent.toLocaleString('pt-BR')}%</td>
                  <td class="num">{item.blocks}</td>
                  <td class="num">{item.hoursPerWeek.toLocaleString('pt-BR')} h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="tool-sequence-box">
          <p class="tool-sequence-title">
            Sequência intercalada sugerida (sem repetir matéria seguida)
          </p>
          <ol class="tool-sequence">
            {cycle.sequence.map((subjectName, i) => (
              <li class="tool-pill" key={`${subjectName}-${i}`}>
                <span class="tag">#{i + 1}</span> {subjectName}
              </li>
            ))}
          </ol>
        </div>

        {cycle.sequence.length > 0 && (
          <div class="tool-actions">
            <button
              type="button"
              class="cta-accent"
              data-testid="cycle-use-in-app"
              onClick={() => openCycleInApp(cycle.blockMinutes, cycle.sequence)}
            >
              Usar este ciclo no meu plano
            </button>
            <span class="note">Abre uma prévia no Extrato. Nada é salvo até você confirmar.</span>
          </div>
        )}
      </div>
    </section>
  );
}
