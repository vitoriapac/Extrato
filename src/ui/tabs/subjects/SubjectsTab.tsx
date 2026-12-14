import { SubjectBlock } from './SubjectBlock.js';
import { SegmentedControl } from '../../primitives/tabs.js';
import { Icon } from '../../primitives/icon.js';
import { InputField } from '../../primitives/input-field.js';
import { createProgressiveList } from '../../progressive-list.js';
import { formatDateBR } from '../../../core/format-date.js';

export interface SubjectsTabProps {
  subjects: any[];
  archivedSubjects: any[];
  searchQuery?: string;
  subjectExamFilter?: string;
  /** Concursos que a pessoa configurou; tags de outros editais no catálogo não viram filtro. */
  configuredExamTags?: readonly string[];
  subjectProgressFn: (subject: any) => number;
  accuracyTrends?: Map<string, Array<number | null>>;
  accuracy30?: Map<string, number | null>;
  subjectColorFn?: (subject: any) => number;
  subjectTopicFilters: Map<string, { status: string; difficulty: string }>;
  subjectTopicPages: Map<string, number>;
  openNotesIds: Set<string>;
  statusOptions: readonly string[];
  statusClasses: Record<string, string>;
  difficultyOptions: readonly string[];
  difficultyClasses: Record<string, string>;
  topicMatchesExamFn: (topic: any) => boolean;
  matchesSearchFn: (subject: any, topic: any, query: string) => boolean;
  pluralizeFn: (count: number, singular: string, plural?: string) => string;
  renderFooterFn?: (options: any) => string;
  getAnalyticsStateModel?: (subject: any, topic: any) => any;
  getStrategyEditorModel?: (subject: any, topic: any) => any;
  onSelectSubtab?: (key: 'materias' | 'verticalizado' | 'leis' | 'jurisprudencia') => void;
}

export function SubjectsTab({
  subjects,
  archivedSubjects,
  searchQuery = '',
  subjectExamFilter = 'all',
  configuredExamTags = [],
  subjectProgressFn,
  accuracyTrends,
  accuracy30,
  subjectColorFn,
  subjectTopicFilters,
  subjectTopicPages,
  openNotesIds,
  statusOptions,
  statusClasses,
  difficultyOptions,
  difficultyClasses,
  topicMatchesExamFn,
  matchesSearchFn,
  pluralizeFn,
  renderFooterFn,
  getAnalyticsStateModel,
  getStrategyEditorModel,
  onSelectSubtab,
}: SubjectsTabProps) {
  // Empty state when completely clean
  if (
    subjects.length === 0 &&
    archivedSubjects.length === 0 &&
    !searchQuery &&
    subjectExamFilter === 'all'
  ) {
    return (
      <div class="empty-state">
        <p>Nenhuma disciplina cadastrada ainda.</p>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <button type="button" class="btn" data-delegated-click="addSubject()">
            <Icon name="plus" size={14} class="icon-inline" />
            Adicionar primeira disciplina
          </button>
          <button
            type="button"
            class="btn ghost"
            onClick={() =>
              onSelectSubtab
                ? onSelectSubtab('verticalizado')
                : document.getElementById('subjectsTab-verticalizado')?.click()
            }
          >
            Colar Edital (PDF)
          </button>
        </div>
      </div>
    );
  }

  const KNOWN_EXAM_LABELS: Record<string, string> = {
    bb: 'BB',
    caixa: 'Caixa',
    'caixa-ti': 'Caixa TI',
  };
  const configured = new Set(configuredExamTags);
  const presentExamTags = Array.from(
    new Set([
      ...subjects.flatMap((subject: any) =>
        (subject.topics || []).flatMap((topic: any) =>
          Array.isArray(topic.examTags)
            ? topic.examTags.filter((tag: string) => !configured.size || configured.has(tag))
            : []
        )
      ),
      ...(subjectExamFilter !== 'all' && subjectExamFilter !== 'common' ? [subjectExamFilter] : []),
    ])
  );
  const EXAM_FILTER_BUTTONS = [
    { value: 'all', label: 'Todos' },
    ...presentExamTags.map(tag => ({
      value: String(tag),
      label: KNOWN_EXAM_LABELS[String(tag)] || String(tag).toUpperCase(),
    })),
    { value: 'common', label: 'Comuns' },
  ];

  // Filtrar por concurso só ajuda com dois ou mais concursos no conteúdo.
  const showExamFilter = subjectExamFilter !== 'all' || presentExamTags.length > 1;
  const anyExpanded = subjects.some((s: any) => !s.collapsed);

  return (
    <>
      <div class="subject-search">
        <InputField
          id="subjectContentSearch"
          label="Buscar disciplina ou tópico"
          size="compact"
          type="search"
          value={searchQuery}
          placeholder="Nome da disciplina ou tópico"
        />
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p role="status" class="m-0">
            {subjects.length}{' '}
            {subjects.length === 1 ? 'disciplina encontrada' : 'disciplinas encontradas'}.
            {subjects.length > 0 && (
              <span class="subjects-accuracy-legend">
                {' '}
                À direita, o acerto dos últimos 30 dias.
              </span>
            )}
          </p>
          {subjects.length > 1 && (
            <button
              type="button"
              class="btn ghost small"
              data-delegated-click="toggleAllSubjects()"
            >
              {anyExpanded ? 'Recolher todas' : 'Expandir todas'}
            </button>
          )}
        </div>
      </div>

      {showExamFilter && (
        <SegmentedControl
          label="Filtrar conteúdo por concurso"
          size="sm"
          className="exam-scope-filter"
          value={subjectExamFilter}
          onChange={() => {}}
          options={EXAM_FILTER_BUTTONS.map(item => ({
            value: item.value,
            label: item.label,
            buttonProps: {
              'data-delegated-click': `setSubjectExamFilter('${item.value}')`,
              'data-exam-filter': item.value,
            },
          }))}
        />
      )}
      {subjects.length === 0 ? (
        <div class="empty-state">
          <p>Nenhuma disciplina corresponde à busca e aos filtros atuais.</p>
          <button type="button" class="btn" data-delegated-click="clearSubjectFilters()">
            Limpar busca e filtros
          </button>
        </div>
      ) : (
        subjects.map((subject, idx) => {
          const progress = subjectProgressFn(subject);
          const subjectTopics = (subject.topics || []).filter(
            (t: any) => !t.archived && topicMatchesExamFn(t)
          );
          const topicFilter = subjectTopicFilters.get(subject.id) || {
            status: '',
            difficulty: '',
          };
          const collapsed = Boolean(subject.collapsed && !searchQuery);
          const allVisibleTopics = subjectTopics.filter(
            (topic: any) =>
              matchesSearchFn(subject, topic, searchQuery) &&
              (!topicFilter.status || topic.status === topicFilter.status) &&
              (!topicFilter.difficulty || topic.difficulty === topicFilter.difficulty)
          );
          const topicList = createProgressiveList({
            items: allVisibleTopics,
            mode: 'pages',
            page: subjectTopicPages.get(subject.id) ?? 1,
          });
          // Grava a página já limitada: apagar o último tópico da última página cai na anterior.
          if (topicList.page > 1 || subjectTopicPages.has(subject.id))
            subjectTopicPages.set(subject.id, topicList.page);
          const visibleTopics = topicList.visibleItems;
          const listKey = `subjectTopics:${subject.id}`;
          const archivedTopics = (subject.topics || []).filter((t: any) => t.archived);

          return (
            <SubjectBlock
              key={subject.id}
              subject={subject}
              index={idx}
              totalSubjects={subjects.length}
              progressPercent={progress}
              accuracyTrend={accuracyTrends?.get(subject.id)}
              accuracy30={accuracy30?.get(subject.id)}
              colorSlot={subjectColorFn ? subjectColorFn(subject) : 1}
              subjectTopics={subjectTopics}
              visibleTopics={visibleTopics}
              allVisibleTopicsCount={allVisibleTopics.length}
              archivedTopics={archivedTopics}
              collapsed={collapsed}
              topicFilter={topicFilter}
              openNotesIds={openNotesIds}
              statusOptions={statusOptions}
              statusClasses={statusClasses}
              difficultyOptions={difficultyOptions}
              difficultyClasses={difficultyClasses}
              searchQuery={searchQuery}
              pagination={{
                total: allVisibleTopics.length,
                page: topicList.page,
                pageSize: topicList.pageSize,
                listKey,
                label: `tópicos filtrados · ${subjectTopics.length} no total`,
              }}
              renderFooterFn={renderFooterFn}
              getAnalyticsStateModel={getAnalyticsStateModel}
              getStrategyEditorModel={getStrategyEditorModel}
            />
          );
        })
      )}

      {archivedSubjects.length > 0 && (
        <div class="archived-section">
          <div class="archived-section-title">Disciplinas arquivadas</div>
          {archivedSubjects.map(s => (
            <div key={s.id} class="archived-item">
              <div>
                <div class="archived-item-name">{s.name}</div>
                <div class="archived-item-date">
                  Arquivada em {s.archivedAt ? formatDateBR(s.archivedAt) : '—'} ·{' '}
                  {pluralizeFn(s.topics.length, 'tópico')}
                </div>
              </div>
              <div class="archived-item-actions">
                <button
                  type="button"
                  class="btn ghost small"
                  data-delegated-click={`restoreSubject('${s.id}')`}
                >
                  Restaurar
                </button>
                <button
                  type="button"
                  class="btn danger"
                  data-delegated-click={`requestPermanentSubjectDelete('${s.id}')`}
                >
                  Excluir definitivamente
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
