import { useState } from 'preact/hooks';
import type { ExamExtraPhase, ExamExtraPhaseKind } from '../../core/types.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

export interface ExamExtraPhasesCardProps {
  phases: ExamExtraPhase[];
  onAddPhase: (input: {
    kind: ExamExtraPhaseKind;
    title: string;
    date: string | null;
    targetMark: string;
  }) => void;
  onTogglePhase: (phaseId: string) => void;
  onRemovePhase: (phaseId: string) => void;
}

const PHASE_KIND_LABELS: Record<ExamExtraPhaseKind, string> = {
  taf: 'TAF',
  titulos: 'Títulos',
  oral: 'Prova oral',
  psicotecnico: 'Psicotécnico',
  outro: 'Outra etapa',
};

const formatDatePt = (iso: string) => iso.split('-').reverse().join('/');

export function ExamExtraPhasesCard({
  phases = [],
  onAddPhase,
  onTogglePhase,
  onRemovePhase,
}: ExamExtraPhasesCardProps) {
  const [kind, setKind] = useState<ExamExtraPhaseKind>('taf');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [targetMark, setTargetMark] = useState('');
  const [formError, setFormError] = useState('');

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Informe o nome da etapa ou exercício.');
      return;
    }
    setFormError('');
    onAddPhase({
      kind,
      title: cleanTitle,
      date: date || null,
      targetMark: targetMark.trim(),
    });
    setTitle('');
    setDate('');
    setTargetMark('');
  };

  return (
    <details class="decision-fold mt-4" id="examExtraPhasesFold" open={phases.length > 0}>
      <summary class="cursor-pointer text-sm font-medium text-content-primary">
        Outras fases da prova (TAF, títulos, oral)
        {phases.length > 0 ? ` · ${phases.filter(p => p.completed).length}/${phases.length}` : ''}
      </summary>
      <div class="pt-3 space-y-3">
        <p class="text-xs text-content-secondary m-0">
          Checklist simples de datas e marcas-alvo para etapas eliminatórias ou classificatórias fora
          da prova objetiva.
        </p>

        {phases.length > 0 && (
          <ul class="space-y-2 m-0 p-0 list-none" aria-label="Checklist de outras fases">
            {phases.map(phase => (
              <li
                key={phase.id}
                class="flex items-center justify-between gap-3 rounded-default border border-border-default bg-surface-card px-3 py-2 text-xs"
              >
                <label class="flex items-start gap-3 min-h-[44px] py-1 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={phase.completed}
                    onChange={() => onTogglePhase(phase.id)}
                    aria-label={`Marcar ${phase.title} como concluído`}
                    class="mt-0.5 h-5 w-5 accent-brand cursor-pointer shrink-0"
                  />
                  <span class="space-y-0.5">
                    <span
                      class={`block font-medium ${
                        phase.completed
                          ? 'line-through text-content-secondary'
                          : 'text-content-primary'
                      }`}
                    >
                      {PHASE_KIND_LABELS[phase.kind]} · {phase.title}
                    </span>
                    {(phase.date || phase.targetMark) && (
                      <span class="block text-content-secondary font-data">
                        {[
                          phase.date ? `Data: ${formatDatePt(phase.date)}` : null,
                          phase.targetMark ? `Meta: ${phase.targetMark}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => onRemovePhase(phase.id)}
                  aria-label={`Remover etapa ${phase.title}`}
                  class="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded text-content-secondary hover:text-red hover:bg-red-bg cursor-pointer"
                >
                  <Icon name="trash" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleSubmit} class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <label class="sm:col-span-3 text-xs space-y-1">
            <span class="block text-content-secondary">Tipo</span>
            <select
              class="select-control ui-select-field__control w-full min-h-[44px]"
              value={kind}
              onChange={e => setKind((e.target as HTMLSelectElement).value as ExamExtraPhaseKind)}
              aria-label="Tipo de fase"
            >
              {Object.entries(PHASE_KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label class="sm:col-span-4 text-xs space-y-1">
            <span class="block text-content-secondary">Etapa ou exercício</span>
            <input
              type="text"
              class="w-full min-h-[44px] rounded border border-border-default bg-surface-card px-3 py-2 text-xs text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              placeholder="Ex.: Corrida 2.400m / Títulos"
              maxLength={80}
              value={title}
              aria-invalid={Boolean(formError) || undefined}
              aria-describedby={formError ? 'examExtraPhaseError' : undefined}
              onInput={e => {
                setTitle((e.target as HTMLInputElement).value);
                if (formError) setFormError('');
              }}
              aria-label="Etapa ou exercício"
            />
          </label>
          <label class="sm:col-span-2 text-xs space-y-1">
            <span class="block text-content-secondary">Data</span>
            <input
              type="date"
              class="w-full min-h-[44px] rounded border border-border-default bg-surface-card px-3 py-2 text-xs text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              value={date}
              onInput={e => setDate((e.target as HTMLInputElement).value)}
              aria-label="Data da etapa"
            />
          </label>
          <label class="sm:col-span-3 text-xs space-y-1">
            <span class="block text-content-secondary">Marca-alvo</span>
            <input
              type="text"
              class="w-full min-h-[44px] rounded border border-border-default bg-surface-card px-3 py-2 text-xs text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              placeholder="Ex.: 12 min / 3 pontos"
              maxLength={80}
              value={targetMark}
              onInput={e => setTargetMark((e.target as HTMLInputElement).value)}
              aria-label="Marca-alvo da etapa"
            />
          </label>
          <div class="sm:col-span-12 flex items-center justify-between gap-2">
            {formError ? (
              <p id="examExtraPhaseError" class="text-xs text-red m-0" role="alert">
                {formError}
              </p>
            ) : (
              <span />
            )}
            <Button type="submit" variant="tonal" size="small">
              <Icon name="plus" size={14} class="icon-inline" />
              <span>Adicionar etapa</span>
            </Button>
          </div>
        </form>
      </div>
    </details>
  );
}
