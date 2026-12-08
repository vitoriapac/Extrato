import type { JSX } from 'preact';
import type {
  QuestionLogFilters,
  QuestionLogPeriod,
} from '../../../domain/questions/question-log-filter.js';
import { Button } from '../../primitives/button.js';
import { SelectField } from '../../primitives/select-field.js';

export interface QuestionLogFilterBarProps {
  filters: QuestionLogFilters;
  pageSize: number;
  totalCount: number;
  filteredCount: number;
  subjects: Array<{ id: string; name: string }>;
  bancas: string[];
  onChangeFilters: (next: QuestionLogFilters) => void;
  onChangePageSize: (nextSize: number) => void;
  onClearFilters: () => void;
}

const PERIOD_OPTIONS: Array<{ value: QuestionLogPeriod; label: string }> = [
  { value: 'all', label: 'Todo o histórico' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: '180d', label: 'Últimos 6 meses' },
];

const PAGE_SIZE_OPTIONS = [10, 20, 50];

/** Barra de filtros e tamanho de página para histórico de questões de longo prazo. */
export function QuestionLogFilterBar({
  filters,
  pageSize,
  totalCount,
  filteredCount,
  subjects,
  bancas,
  onChangeFilters,
  onChangePageSize,
  onClearFilters,
}: QuestionLogFilterBarProps): JSX.Element | null {
  if (totalCount === 0) return null;

  const hasActiveFilter =
    filters.period !== 'all' || Boolean(filters.subjectId) || Boolean(filters.banca);

  return (
    <section
      class="flex flex-wrap items-end justify-between gap-3 rounded-default border border-border-default bg-surface-card p-3"
      aria-label="Filtros do histórico de questões"
      data-testid="question-log-filter-bar"
    >
      <div class="flex flex-wrap items-end gap-3">
        <SelectField
          id="questionFilterPeriod"
          label="Período"
          size="compact"
          value={filters.period}
          options={PERIOD_OPTIONS}
          onChange={event =>
            onChangeFilters({
              ...filters,
              period: (event.currentTarget as HTMLSelectElement).value as QuestionLogPeriod,
            })
          }
        />
        <SelectField
          id="questionFilterSubject"
          label="Disciplina"
          size="compact"
          value={filters.subjectId}
          options={[
            { value: '', label: 'Todas as disciplinas' },
            ...subjects.map(s => ({ value: s.id, label: s.name })),
          ]}
          onChange={event =>
            onChangeFilters({
              ...filters,
              subjectId: (event.currentTarget as HTMLSelectElement).value,
            })
          }
        />
        {bancas.length > 0 && (
          <SelectField
            id="questionFilterBanca"
            label="Banca"
            size="compact"
            value={filters.banca}
            options={[
              { value: '', label: 'Todas as bancas' },
              ...bancas.map(b => ({ value: b, label: b })),
            ]}
            onChange={event =>
              onChangeFilters({
                ...filters,
                banca: (event.currentTarget as HTMLSelectElement).value,
              })
            }
          />
        )}
        <SelectField
          id="questionFilterPageSize"
          label="Por página"
          size="compact"
          value={String(pageSize)}
          options={PAGE_SIZE_OPTIONS.map(n => ({ value: String(n), label: `${n} lotes` }))}
          onChange={event =>
            onChangePageSize(Number((event.currentTarget as HTMLSelectElement).value) || 10)
          }
        />
      </div>

      <div class="flex flex-wrap items-center gap-2 text-xs text-content-secondary">
        <span data-testid="question-filter-count" aria-live="polite">
          {hasActiveFilter
            ? `${filteredCount} de ${totalCount} ${totalCount === 1 ? 'lote' : 'lotes'}`
            : `${totalCount} ${totalCount === 1 ? 'lote no histórico' : 'lotes no histórico'}`}
        </span>
        {hasActiveFilter && (
          <Button
            id="questionFilterResetBtn"
            variant="ghost"
            size="small"
            onClick={onClearFilters}
          >
            Limpar filtros
          </Button>
        )}
      </div>
    </section>
  );
}
