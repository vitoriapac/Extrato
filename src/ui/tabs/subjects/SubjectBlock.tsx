import { formatPercent } from '../../../core/format-number.js';
import { formatDateBR } from '../../../core/format-date.js';
import { SubjectTopicRow, DIFFICULTY_LABELS } from './SubjectTopicRow.js';
import { CollectionFooter } from '../../components/CollectionFooter.js';
import { Icon } from '../../primitives/icon.js';
import { SelectField } from '../../primitives/select-field.js';
import { Sparkline, StackedBar } from '../../primitives/charts/charts.js';
import { SUBJECT_COLOR_NAMES } from '../../../domain/subjects/subject-color.js';

export interface SubjectBlockProps {
  subject: any;
  index: number;
  totalSubjects: number;
  progressPercent: number;
  /** Weekly question accuracy, oldest first; missing when the subject has no recent questions. */
  accuracyTrend?: Array<number | null>;
  /** Acerto dos últimos 30 dias, o mesmo de Saúde do Edital e Desempenho. */
  accuracy30?: number | null;
  /** Palette slot 1–8; the swatch always sits next to the name. */
  colorSlot?: number;
  subjectTopics: any[];
  visibleTopics: any[];
  allVisibleTopicsCount: number;
  archivedTopics: any[];
  collapsed: boolean;
  topicFilter: { status: string; difficulty: string };
  openNotesIds: Set<string>;
  statusOptions: readonly string[];
  statusClasses: Record<string, string>;
  difficultyOptions: readonly string[];
  difficultyClasses: Record<string, string>;
  searchQuery?: string;
  pagination?: {
    total: number;
    page: number;
    pageSize: number;
    listKey: string;
    label: string;
  };
  renderFooterFn?: (options: any) => string;
  getAnalyticsStateModel?: (subject: any, topic: any) => any;
  getStrategyEditorModel?: (subject: any, topic: any) => any;
}

export function SubjectBlock({
  subject,
  index,
  totalSubjects,
  progressPercent,
  accuracyTrend,
  accuracy30,
  colorSlot = 1,
  subjectTopics,
  visibleTopics,
  allVisibleTopicsCount,
  archivedTopics,
  collapsed,
  topicFilter,
  openNotesIds,
  statusOptions,
  statusClasses,
  difficultyOptions,
  difficultyClasses,
  searchQuery = '',
  pagination,
  renderFooterFn,
  getAnalyticsStateModel,
  getStrategyEditorModel,
}: SubjectBlockProps) {
  const isFirst = index === 0;
  const isLast = index === totalSubjects - 1;
  const isEmptySubject =
    subjectTopics.length === 0 && !topicFilter.status && !topicFilter.difficulty && !searchQuery;
  const statusCount = (status: string) =>
    subjectTopics.filter((topic: any) => (topic.status || 'Não iniciado') === status).length;

  return (
    <div
      class={`subject-block subject-color-${colorSlot}`}
      data-subject-id={subject.id}
      data-subject-color={colorSlot}
    >
      <div class="subject-header">
        <button
          type="button"
          class="subject-header-trigger subject-header-left"
          aria-expanded={!collapsed}
          aria-controls={`subject-body-${subject.id}`}
          data-delegated-click={`toggleSubject('${subject.id}')`}
        >
          <span class={`subject-color-swatch subject-color-${colorSlot}`} aria-hidden="true" />
          <span class="subject-name">{subject.name}</span>
        </button>
        <div class="subject-header-actions">
          <span class="subject-progress-pill">
            {progressPercent}% de progresso ·{' '}
            {allVisibleTopicsCount === subjectTopics.length
              ? `${subjectTopics.length} ${subjectTopics.length === 1 ? 'tópico' : 'tópicos'}`
              : `${allVisibleTopicsCount} de ${subjectTopics.length} tópicos filtrados`}
          </span>
          <span
            class="subject-progress-bar"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progresso de ${subject.name}`}
          >
            <span style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }} />
          </span>
          {/* O rótulo visível fica uma vez acima da lista; aqui só o leitor de tela o ouve. */}
          <span class="subject-recent-accuracy" title="Acerto nos últimos 30 dias">
            <span class="sr-only">Acerto · 30 dias </span>
            <b>{typeof accuracy30 === 'number' ? formatPercent(accuracy30) : '—'}</b>
          </span>
          <button
            type="button"
            class="subject-toggle btn ghost small"
            aria-expanded={!collapsed}
            disabled={Boolean(searchQuery)}
            title={searchQuery ? 'A busca mantém os resultados abertos' : undefined}
            aria-controls={`subject-body-${subject.id}`}
            data-delegated-click={`event.stopPropagation();toggleSubject('${subject.id}')`}
          >
            <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={16} />
            <span class="sr-only">
              {collapsed ? 'Abrir tópicos' : 'Fechar tópicos'} de {subject.name}
            </span>
          </button>
          <details
            class="action-menu subject-action-menu"
            data-delegated-click="event.stopPropagation()"
          >
            <summary
              class="btn ghost small"
              aria-label={`Ações de ${subject.name}`}
              data-delegated-click="event.stopPropagation()"
            >
              <Icon name="dots" size={16} />
            </summary>
            <div class="action-menu__items">
              <button
                type="button"
                disabled={isFirst}
                data-delegated-click={`event.stopPropagation();moveSubject('${subject.id}', -1)`}
                aria-label={`Mover ${subject.name} para cima`}
              >
                Mover para cima
              </button>
              <button
                type="button"
                disabled={isLast}
                data-delegated-click={`event.stopPropagation();moveSubject('${subject.id}', 1)`}
                aria-label={`Mover ${subject.name} para baixo`}
              >
                Mover para baixo
              </button>
              <button
                type="button"
                data-delegated-click={`event.stopPropagation();promptRenameSubject('${subject.id}')`}
              >
                Renomear disciplina
              </button>
              <button
                type="button"
                data-delegated-click={`event.stopPropagation();duplicateSubject('${subject.id}')`}
              >
                Duplicar disciplina
              </button>
              <div class="subject-color-field" data-delegated-click="event.stopPropagation()">
                <SelectField
                  label="Cor"
                  inline
                  size="compact"
                  aria-label={`Cor de ${subject.name}`}
                  data-delegated-change={`setSubjectColor('${subject.id}', this.value)`}
                  value={String(colorSlot)}
                  options={SUBJECT_COLOR_NAMES.map((name, index) => ({
                    value: String(index + 1),
                    label: name,
                  }))}
                />
              </div>
              <button
                type="button"
                data-delegated-click={`event.stopPropagation();archiveSubject('${subject.id}')`}
              >
                Arquivar disciplina
              </button>
              <span class="action-menu__hint">
                Para excluir definitivamente, arquive primeiro e use a seção de disciplinas
                arquivadas.
              </span>
            </div>
          </details>
        </div>
      </div>

      {!collapsed && subjectTopics.length > 0 && (
        <div class="subject-overview">
          <StackedBar
            className="subject-overview__status"
            label={`Tópicos de ${subject.name} por status`}
            parts={[
              { label: 'Concluído', value: statusCount('Concluído'), tone: 'primary' },
              { label: 'Revisão', value: statusCount('Revisão'), tone: 'primary-soft' },
              { label: 'Em andamento', value: statusCount('Em andamento'), tone: 'primary-faint' },
              { label: 'Não iniciado', value: statusCount('Não iniciado'), tone: 'empty' },
            ]}
          />
          <span class="subject-overview__trend">
            <Sparkline
              values={accuracyTrend || []}
              label={`Acerto semanal em questões de ${subject.name}`}
              unit="%"
              connectGaps
              width={72}
              height={22}
            />
            <small>Acerto por janela de 7 dias · últimas 8 semanas</small>
          </span>
        </div>
      )}

      <div id={`subject-body-${subject.id}`} class={`subject-body ${collapsed ? 'collapsed' : ''}`}>
        {!collapsed && (
          <>
            {isEmptySubject && (
              <p class="helper-text" role="status">
                Nenhum tópico ainda. Adicione o primeiro para começar a acompanhar esta disciplina.
              </p>
            )}
            <div class="add-topic-row">
              <button
                type="button"
                class="btn ghost small"
                data-delegated-click={`addTopic('${subject.id}')`}
              >
                <Icon name="plus" size={14} class="icon-inline" />
                Adicionar tópico
              </button>
            </div>

            {!isEmptySubject && (
              <div class="subject-topic-filters">
                <SelectField
                  label={`Filtrar tópicos de ${subject.name} por status`}
                  hideLabel
                  size="compact"
                  aria-label={`Filtrar tópicos de ${subject.name} por status`}
                  data-delegated-change={`setSubjectTopicFilter('${subject.id}','status',this.value)`}
                  value={topicFilter.status}
                  options={[
                    { value: '', label: 'Todos os status' },
                    ...statusOptions.map(opt => ({ value: opt, label: opt })),
                  ]}
                />
                <SelectField
                  label={`Filtrar tópicos de ${subject.name} por dificuldade`}
                  hideLabel
                  size="compact"
                  aria-label={`Filtrar tópicos de ${subject.name} por dificuldade`}
                  data-delegated-change={`setSubjectTopicFilter('${subject.id}','difficulty',this.value)`}
                  value={topicFilter.difficulty}
                  options={[
                    { value: '', label: 'Todos os níveis' },
                    ...difficultyOptions.map(opt => ({
                      value: opt,
                      label: DIFFICULTY_LABELS[opt] || opt,
                    })),
                  ]}
                />
              </div>
            )}

            {!isEmptySubject && visibleTopics.length === 0 ? (
              <div class="empty-state empty-state--compact">
                <p class="m-0">Nenhum tópico corresponde aos filtros selecionados.</p>
                <button
                  type="button"
                  class="btn ghost small"
                  data-delegated-click={`setSubjectTopicFilter('${subject.id}','status','');setSubjectTopicFilter('${subject.id}','difficulty','')`}
                >
                  Limpar filtros
                </button>
              </div>
            ) : (
              !isEmptySubject && (
                <div class="ledger-scroll">
                  <table class="ledger">
                    <thead>
                      <tr>
                        <th style={{ width: '22%' }}>Tópico</th>
                        <th style={{ width: '13%' }}>Status</th>
                        <th style={{ width: '13%' }}>Dificuldade</th>
                        <th style={{ width: '9%' }}>Detalhes</th>
                        <th style={{ width: '6%' }}>
                          <span class="sr-only">Ações</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTopics.map(topic => {
                        const isOpenNotes = openNotesIds.has(topic.id);
                        // Analytics and the strategy editor are costly per topic and only show in the open notes row.
                        return (
                          <SubjectTopicRow
                            key={topic.id}
                            subjectId={subject.id}
                            topic={topic}
                            isOpenNotes={isOpenNotes}
                            statusOptions={statusOptions}
                            statusClasses={statusClasses}
                            difficultyOptions={difficultyOptions}
                            difficultyClasses={difficultyClasses}
                            analyticsStateModel={
                              isOpenNotes ? getAnalyticsStateModel?.(subject, topic) : null
                            }
                            strategyEditorModel={
                              isOpenNotes ? getStrategyEditorModel?.(subject, topic) : null
                            }
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {pagination &&
              (renderFooterFn ? (
                <div class="list-summary-footer">
                  {renderFooterFn({
                    variant: 'block',
                    total: pagination.total,
                    page: pagination.page,
                    pageSize: pagination.pageSize,
                    pageAction: (n: number) => `goToListPage('${pagination.listKey}',${n})`,
                    label: pagination.label,
                  })}
                </div>
              ) : (
                <CollectionFooter
                  total={pagination.total}
                  page={pagination.page}
                  pageSize={pagination.pageSize}
                  pageAction={n => `goToListPage('${pagination.listKey}',${n})`}
                  label={pagination.label}
                />
              ))}

            {archivedTopics.length > 0 && (
              <div class="archived-section">
                <div class="archived-section-title">Tópicos arquivados</div>
                {archivedTopics.map(t => (
                  <div key={t.id} class="archived-item">
                    <div>
                      <div class="archived-item-name">{t.name || 'Tópico sem nome'}</div>
                      <div class="archived-item-date">
                        Arquivado em {t.archivedAt ? formatDateBR(t.archivedAt) : '—'}
                      </div>
                    </div>
                    <div class="archived-item-actions">
                      <button
                        type="button"
                        class="btn ghost small"
                        data-delegated-click={`restoreTopic('${subject.id}','${t.id}')`}
                      >
                        Restaurar
                      </button>
                      <button
                        type="button"
                        class="btn danger"
                        data-delegated-click={`requestPermanentTopicDelete('${subject.id}','${t.id}')`}
                      >
                        Excluir definitivamente
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
