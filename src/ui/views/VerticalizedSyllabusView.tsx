import { useState } from 'preact/hooks';
import type { TopicBookmark, TopicStageChecklist, TopicStatus } from '../../core/types.js';
import {
  parseRawSyllabusText,
  type ParsedSyllabusSubject,
  type RawSyllabusParsedResult,
} from '../../application/subjects/raw-syllabus-parser.js';
import type { TopicEquivalenceRecord } from '../../core/types.js';
import type {
  PostEditalBlueprintSubjectLike,
  PostEditalQuestionLike,
  PostEditalSessionLike,
} from '../../domain/exams/post-edital-diff.js';
import { PostEditalDiffModal } from '../modals/PostEditalDiffModal.js';
import { Collapsible } from '../primitives/collapsible.js';
import { Dialog } from '../primitives/dialog.js';
import { InputField, TextareaField } from '../primitives/input-field.js';
import { Button } from '../primitives/button.js';
import { Badge } from '../primitives/badge.js';
import { Icon } from '../primitives/icon.js';
import { SelectField } from '../primitives/select-field.js';
import { buildPracticeLinks } from '../../domain/questions/practice-link-generator.js';
import { evaluateLawRecency } from '../../domain/analytics/law-recency.js';

export interface VerticalizedTopicItem {
  id: string;
  name: string;
  status?: TopicStatus | string;
  stageChecklist?: TopicStageChecklist | null;
  bookmark?: TopicBookmark | null;
  link?: string;
  customPracticeUrl?: string;
  lastLawReadAt?: string | null;
  legislativeUpdatePending?: boolean;
  legislativeUpdateNote?: string | null;
}

export interface VerticalizedSubjectItem {
  id: string;
  name: string;
  topics: VerticalizedTopicItem[];
}

export interface VerticalizedSyllabusViewProps {
  subjects: VerticalizedSubjectItem[];
  todayDate?: string;
  targetBanca?: string | null;
  onToggleStage?: (topicId: string, stage: keyof TopicStageChecklist, done: boolean) => void;
  onMarkLawRead?: (topicId: string) => void;
  onToggleLegislativeUpdate?: (topicId: string, pending: boolean) => void;
  onStartStudy?: (subjectId: string, topicId: string) => void;
  onOpenTopicIntelligence?: (subjectId: string, topicId: string) => void;
  onImportParsedSyllabus?: (result: RawSyllabusParsedResult) => void;
  postEditalContext?: {
    equivalences?: TopicEquivalenceRecord[];
    sessions?: PostEditalSessionLike[];
    questions?: PostEditalQuestionLike[];
    blueprintSubjects?: PostEditalBlueprintSubjectLike[];
    daysToExam?: number | null;
    weeklyAvailableMinutes?: number;
  };
}

export function VerticalizedSyllabusView({
  subjects = [],
  todayDate = '',
  targetBanca = null,
  onToggleStage,
  onMarkLawRead,
  onToggleLegislativeUpdate,
  onStartStudy,
  onOpenTopicIntelligence,
  onImportParsedSyllabus,
  postEditalContext,
}: VerticalizedSyllabusViewProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedSubjectIds, setExpandedSubjectIds] = useState<Set<string> | null>(null);
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [postEditalOpen, setPostEditalOpen] = useState<boolean>(false);
  const [rawText, setRawText] = useState<string>('');
  const [parsedPreview, setParsedPreview] = useState<RawSyllabusParsedResult | null>(null);

  const normalizedQuery = searchQuery
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const subjectScoped =
    selectedSubjectId === 'all' ? subjects : subjects.filter(s => s.id === selectedSubjectId);

  const filteredSubjects = !normalizedQuery
    ? subjectScoped
    : subjectScoped
        .map(subject => {
          const subjectMatches = subject.name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .includes(normalizedQuery);
          if (subjectMatches) return subject;
          const matchingTopics = subject.topics.filter(topic =>
            topic.name
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase()
              .includes(normalizedQuery)
          );
          return { ...subject, topics: matchingTopics };
        })
        .filter(subject => subject.topics.length > 0);

  const totalTopics = subjects.reduce((sum, s) => sum + s.topics.length, 0);
  const isFiltered = selectedSubjectId !== 'all' || normalizedQuery.length > 0;
  const effectiveExpandedIds =
    expandedSubjectIds ?? new Set<string>(subjects[0]?.id ? [subjects[0].id] : []);
  const allFilteredExpanded =
    filteredSubjects.length > 0 && filteredSubjects.every(s => effectiveExpandedIds.has(s.id));

  function toggleSubjectExpanded(subjectId: string) {
    setExpandedSubjectIds(prev => {
      const base = prev ?? new Set<string>(subjects[0]?.id ? [subjects[0].id] : []);
      const next = new Set(base);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  }

  function toggleAllExpanded() {
    setExpandedSubjectIds(() =>
      allFilteredExpanded ? new Set<string>() : new Set<string>(filteredSubjects.map(s => s.id))
    );
  }

  function handleParseText() {
    const result = parseRawSyllabusText(rawText);
    setParsedPreview(result);
  }

  function handleConfirmImport() {
    if (parsedPreview && onImportParsedSyllabus) {
      onImportParsedSyllabus(parsedPreview);
      setImportModalOpen(false);
      setRawText('');
      setParsedPreview(null);
    }
  }

  return (
    <div class="verticalized-syllabus space-y-6">
      {/* Header e Filtros */}
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface-card p-4 rounded-default border border-border-default">
        <div>
          <h3 class="text-base font-semibold text-primary flex items-center gap-2">
            <Icon name="clipboard-text" size={18} class="text-primary shrink-0" />
            <span>Edital verticalizado interativo</span>
          </h3>
          <p class="text-xs text-content-secondary mt-1">
            Acompanhe cada etapa opcional (Teoria, Resumo, Lei Seca e Questões). O status do tópico
            (Concluído/Em andamento) é independente do checklist.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <InputField
            label="Buscar tópico no edital verticalizado"
            hideLabel
            size="compact"
            fullWidth
            className="min-w-[180px] flex-1 sm:flex-initial"
            type="search"
            value={searchQuery}
            placeholder="Buscar tópico ou disciplina..."
            aria-label="Buscar tópico no edital verticalizado"
            onInput={e => setSearchQuery((e.target as HTMLInputElement).value)}
          />
          {/* Seletor de Disciplina */}
          <SelectField
            label="Filtrar por disciplina no edital verticalizado"
            hideLabel
            size="compact"
            className="min-w-0 flex-1 sm:flex-initial"
            value={selectedSubjectId}
            onChange={e => setSelectedSubjectId((e.target as HTMLSelectElement).value)}
            aria-label="Filtrar por disciplina no edital verticalizado"
            options={[
              { value: 'all', label: `Todas as disciplinas (${totalTopics} tópicos)` },
              ...subjects.map(s => ({
                value: s.id,
                label: `${s.name} (${s.topics.length})`,
              })),
            ]}
          />

          {!isFiltered && filteredSubjects.length > 1 && (
            <Button
              variant="secondary"
              size="small"
              className="shrink-0 inline-flex items-center gap-1.5"
              aria-pressed={allFilteredExpanded}
              onClick={toggleAllExpanded}
            >
              <Icon
                name={allFilteredExpanded ? 'chevron-up' : 'chevron-down'}
                size={14}
                class="shrink-0"
              />
              <span>{allFilteredExpanded ? 'Recolher todas' : 'Expandir todas'}</span>
            </Button>
          )}

          {/* Botão de Importar do PDF */}
          <Button
            variant="tonal"
            size="small"
            className="shrink-0 inline-flex items-center gap-2"
            onClick={() => {
              setImportModalOpen(true);
              setParsedPreview(null);
            }}
          >
            <Icon name="file-text" size={14} class="shrink-0" />
            <span>Colar Edital (PDF)</span>
          </Button>
          <Button
            id="openPostEditalDiffBtn"
            data-testid="open-post-edital-diff"
            variant="secondary"
            size="small"
            className="shrink-0 inline-flex items-center gap-2"
            onClick={() => setPostEditalOpen(true)}
          >
            <Icon name="search" size={14} class="shrink-0" />
            <span>Raio-X Pós-Edital</span>
          </Button>
        </div>
      </div>

      {/* Tabela de Tópicos e Checklists */}
      {filteredSubjects.length === 0 || totalTopics === 0 ? (
        <div class="p-8 text-center rounded-default border border-border-subtle bg-surface-subtle text-secondary">
          <p class="font-medium">Nenhum tópico encontrado no edital.</p>
          <p class="text-xs text-muted mt-1">
            Cadastre disciplinas ou use o botão <strong>Colar Edital (PDF)</strong> para importar o
            conteúdo de uma vez.
          </p>
        </div>
      ) : (
        filteredSubjects.map(subject => {
          const isExpanded = isFiltered || effectiveExpandedIds.has(subject.id);
          const doneCount = subject.topics.filter(topic => topic.status === 'Concluído').length;
          const panelId = `verticalized-subject-panel-${subject.id}`;
          return (
            <div
              key={subject.id}
              class="rounded-default border border-border-default bg-surface-card overflow-hidden"
            >
              {/* Cabeçalho da Disciplina */}
              <button
                type="button"
                class={`w-full text-left bg-surface-subtle px-4 py-3 flex justify-between items-center gap-3 cursor-pointer border-0 transition-colors hover:bg-surface-elevated ${isExpanded ? 'border-b border-border-subtle' : ''}`}
                aria-expanded={isExpanded}
                aria-controls={panelId}
                onClick={() => toggleSubjectExpanded(subject.id)}
              >
                <span class="flex items-center gap-2 min-w-0">
                  <Icon
                    name={isExpanded ? 'chevron-down' : 'chevron-right'}
                    size={16}
                    class="text-content-secondary shrink-0"
                  />
                  <span class="font-semibold text-sm text-primary truncate">{subject.name}</span>
                </span>
                <span class="text-xs text-secondary font-medium shrink-0 font-data">
                  {doneCount}/{subject.topics.length} concluídos · {subject.topics.length} tópicos
                </span>
              </button>

              {/* Lista Vertical de Tópicos (montada somente quando expandida) */}
              {isExpanded && (
                <div id={panelId} class="divide-y divide-border-subtle">
                  {subject.topics.map((topic, index) => {
                    const checklist = topic.stageChecklist || {};
                    const checkedCount = [
                      checklist.theoryDone,
                      checklist.summaryDone,
                      checklist.lawOrNotesDone,
                      checklist.questionsDone,
                    ].filter(Boolean).length;
                    const customUrl =
                      topic.customPracticeUrl ||
                      topic.bookmark?.customPracticeUrl ||
                      (topic.link &&
                      (topic.link.includes('tecconcursos') || topic.link.includes('qconcursos'))
                        ? topic.link
                        : undefined);
                    const practiceLinks = buildPracticeLinks({
                      topicName: topic.name,
                      subjectName: subject.name,
                      customUrl,
                    });
                    const lawStatus = todayDate
                      ? evaluateLawRecency(topic, todayDate, targetBanca)
                      : null;
                    return (
                      <div
                        key={topic.id}
                        class="p-3 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                      >
                        {/* Tópico e Código */}
                        <div class="min-w-0 flex-1">
                          <div class="flex items-center gap-2">
                            <span class="text-xs text-muted font-mono shrink-0">
                              #{String(index + 1).padStart(2, '0')}
                            </span>
                            <span class="text-sm font-medium text-primary break-words">
                              {topic.name}
                            </span>
                          </div>
                          {topic.bookmark && (
                            <div class="text-xs text-secondary mt-1 flex items-center gap-1">
                              <Icon name="bookmark" size={12} class="shrink-0" />
                              <span>
                                {topic.bookmark.label || 'Marcador'}:{' '}
                                {topic.bookmark.currentUnit != null
                                  ? `pág. ${topic.bookmark.currentUnit}`
                                  : topic.bookmark.positionText || 'retomar'}
                              </span>
                            </div>
                          )}
                          {lawStatus &&
                            (lawStatus.lastLawReadAt ||
                              lawStatus.needsAttention ||
                              onMarkLawRead) && (
                              <div class="text-xs mt-1.5 flex flex-wrap items-center gap-2">
                                <Badge
                                  variant={
                                    lawStatus.legislativeUpdatePending
                                      ? 'danger'
                                      : lawStatus.isStale
                                        ? 'warning'
                                        : 'default'
                                  }
                                >
                                  {lawStatus.label}
                                </Badge>
                                {onMarkLawRead && (
                                  <button
                                    type="button"
                                    class="min-h-[36px] inline-flex items-center text-xs underline text-content-secondary hover:text-content-primary cursor-pointer bg-transparent border-0 px-1 py-0"
                                    onClick={() => onMarkLawRead(topic.id)}
                                  >
                                    Li a lei hoje
                                  </button>
                                )}
                                {onToggleLegislativeUpdate && (
                                  <button
                                    type="button"
                                    class="min-h-[36px] inline-flex items-center text-xs underline text-content-secondary hover:text-content-primary cursor-pointer bg-transparent border-0 px-1 py-0"
                                    onClick={() =>
                                      onToggleLegislativeUpdate(
                                        topic.id,
                                        !topic.legislativeUpdatePending
                                      )
                                    }
                                  >
                                    {topic.legislativeUpdatePending
                                      ? 'Limpar alteração'
                                      : 'Marcar alteração'}
                                  </button>
                                )}
                              </div>
                            )}
                        </div>

                        {/* Checklists das 4 Etapas: inline no desktop, recolhido em mobile */}
                        <div class="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0 text-xs">
                          <Collapsible
                            className="md:hidden w-full"
                            density="compact"
                            title={`Etapas (${checkedCount}/4)${topic.status === 'Concluído' && checkedCount === 0 ? ' · opcionais' : ''}`}
                          >
                            <div class="flex flex-wrap gap-3 pt-2 pb-1">
                              {(
                                [
                                  ['theoryDone', 'Teoria'],
                                  ['summaryDone', 'Resumo'],
                                  ['lawOrNotesDone', 'Lei Seca'],
                                  ['questionsDone', 'Questões'],
                                ] as const
                              ).map(([key, label]) => (
                                <label
                                  key={key}
                                  class="inline-flex items-center gap-2 cursor-pointer text-secondary select-none min-h-[36px]"
                                >
                                  <input
                                    type="checkbox"
                                    class="rounded text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                                    checked={Boolean(checklist[key])}
                                    onChange={e =>
                                      onToggleStage?.(
                                        topic.id,
                                        key,
                                        (e.target as HTMLInputElement).checked
                                      )
                                    }
                                  />
                                  <span>{label}</span>
                                </label>
                              ))}
                            </div>
                          </Collapsible>

                          <div class="hidden md:flex items-center gap-4">
                            {topic.status === 'Concluído' && checkedCount === 0 && (
                              <span
                                class="text-xs text-content-secondary italic"
                                title="Tópico já marcado como Concluído; o checklist das etapas abaixo é opcional."
                              >
                                etapas opcionais:
                              </span>
                            )}
                            {(
                              [
                                ['theoryDone', 'Teoria'],
                                ['summaryDone', 'Resumo'],
                                ['lawOrNotesDone', 'Lei Seca'],
                                ['questionsDone', 'Questões'],
                              ] as const
                            ).map(([key, label]) => (
                              <label
                                key={key}
                                class="inline-flex items-center gap-2 cursor-pointer text-secondary select-none"
                              >
                                <input
                                  type="checkbox"
                                  class="rounded text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                                  checked={Boolean(checklist[key])}
                                  onChange={e =>
                                    onToggleStage?.(
                                      topic.id,
                                      key,
                                      (e.target as HTMLInputElement).checked
                                    )
                                  }
                                />
                                <span>{label}</span>
                              </label>
                            ))}
                          </div>

                          {/* Status / Ações */}
                          <div class="flex flex-wrap items-center gap-2 md:pl-2 md:border-l border-border-subtle">
                            {topic.status === 'Concluído' ? (
                              <Badge variant="success">Concluído</Badge>
                            ) : topic.status === 'Revisão' ? (
                              <Badge variant="info">Revisão</Badge>
                            ) : topic.status === 'Em andamento' ? (
                              <Badge variant="warning">Em andamento</Badge>
                            ) : (
                              <Badge variant="default">Não iniciado</Badge>
                            )}

                            <details class="verticalized-more-actions relative">
                              <summary class="btn-ghost small inline-flex items-center justify-center min-h-control px-2.5 py-1 rounded border border-border-default bg-transparent text-xs font-medium cursor-pointer select-none text-content-secondary hover:bg-surface-subtle hover:text-heading transition-colors">
                                Recursos
                              </summary>
                              <div class="absolute right-0 mt-1 z-20 flex flex-wrap items-center gap-1.5 rounded-lg border border-border-default bg-surface-card p-2 shadow-[0_10px_24px_var(--shadow-color)] min-w-[200px]">
                                {/* Grupo de Questões TEC / QC */}
                                <div
                                  class="inline-flex items-center rounded-default border border-border-default bg-surface-card overflow-hidden"
                                  role="group"
                                  aria-label={`Praticar questões de ${topic.name}`}
                                >
                                  <a
                                    href={practiceLinks.primaryUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="px-2 py-1 text-xs font-medium text-content-secondary hover:text-content-primary hover:bg-surface-subtle inline-flex items-center gap-1 no-underline transition-colors"
                                    title={
                                      practiceLinks.isCustom
                                        ? 'Abrir caderno personalizado configurado'
                                        : `Abrir caderno de ${topic.name} no TEC Concursos`
                                    }
                                    aria-label={`Praticar questões de ${topic.name} no ${
                                      practiceLinks.isCustom
                                        ? 'caderno personalizado'
                                        : 'TEC Concursos'
                                    } (abre em nova aba)`}
                                  >
                                    <Icon
                                      name="external-link"
                                      size={12}
                                      class="shrink-0 text-content-secondary"
                                    />
                                    <span>{practiceLinks.isCustom ? 'Caderno' : 'TEC'}</span>
                                  </a>
                                  <span class="w-[1px] h-3 bg-border-subtle" />
                                  <a
                                    href={practiceLinks.qcUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="px-2 py-1 text-xs font-medium text-content-secondary hover:text-content-primary hover:bg-surface-subtle inline-flex items-center no-underline transition-colors"
                                    title={`Abrir questões de ${topic.name} no QConcursos`}
                                    aria-label={`Praticar questões de ${topic.name} no QConcursos (abre em nova aba)`}
                                  >
                                    <span>QC</span>
                                  </a>
                                </div>

                                {onOpenTopicIntelligence && (
                                  <button
                                    type="button"
                                    class="min-h-[36px] px-2.5 py-1.5 rounded-default text-xs font-medium bg-surface-card hover:bg-surface-subtle border border-border-default transition-colors text-content-secondary hover:text-content-primary inline-flex items-center gap-1 cursor-pointer"
                                    onClick={() => onOpenTopicIntelligence(subject.id, topic.id)}
                                    aria-label={`Abrir Ficha Inteligente de ${topic.name}`}
                                  >
                                    <Icon name="file-text" size={12} />
                                    <span>Ficha</span>
                                  </button>
                                )}
                              </div>
                            </details>

                            <button
                              type="button"
                              class="min-h-[36px] px-3 py-1.5 rounded-default text-xs font-semibold bg-action-tonal-bg hover:bg-action-tonal-hover border border-border-subtle transition-colors text-action-tonal-text inline-flex items-center gap-1 cursor-pointer"
                              onClick={() => onStartStudy?.(subject.id, topic.id)}
                              aria-label={`Iniciar estudo de ${topic.name}`}
                            >
                              <Icon name="player-play" size={12} class="shrink-0" />
                              <span>Estudar</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Modal de Importação de Edital Bruto (PDF/Texto) */}
      <Dialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Colar conteúdo programático do edital (PDF)"
        maxWidth="lg"
      >
        <div class="space-y-4 text-sm">
          <p class="text-content-secondary leading-relaxed text-xs">
            Copie o texto das matérias e tópicos diretamente do PDF do edital e cole abaixo. O
            Extrato de Estudos identificará automaticamente as disciplinas e dividirá os tópicos
            numerados.
          </p>

          <TextareaField
            id="rawSyllabusTextarea"
            label="Texto bruto do edital:"
            size="compact"
            fullWidth
            textareaClassName="h-44 font-mono text-xs"
            placeholder={`DIREITO CONSTITUCIONAL: 1. Princípios fundamentais. 2. Direitos e deveres individuais. 2.1 Direitos sociais. 3. Organização do Estado.\n\nDIREITO ADMINISTRATIVO: 1. Introdução. 1.1 Regime jurídico. 2. Atos administrativos.`}
            value={rawText}
            onInput={e => setRawText((e.currentTarget as HTMLTextAreaElement).value)}
          />

          <div class="flex justify-between items-center">
            <Button
              variant="tonal"
              onClick={handleParseText}
              disabled={!rawText.trim()}
              className="inline-flex items-center gap-2"
            >
              <Icon name="search" size={14} class="shrink-0" />
              <span>Analisar texto</span>
            </Button>

            {parsedPreview && (
              <span class="text-xs text-content-secondary font-medium">
                {parsedPreview.totalSubjects} matérias · {parsedPreview.totalTopics} tópicos
                encontrados
              </span>
            )}
          </div>

          {/* Prévia dos Dados Analisados */}
          {parsedPreview && (
            <div class="rounded-default bg-surface-subtle p-3 border border-border-subtle max-h-52 overflow-y-auto space-y-2 text-xs">
              <h5 class="font-semibold text-content-primary">Prévia da estrutura:</h5>
              {parsedPreview.warnings?.length > 0 && (
                <div
                  class="rounded border border-border-default bg-surface-card p-2 text-xs text-status-warning"
                  role="status"
                >
                  <strong>Avisos do leitor:</strong> {parsedPreview.warnings.join(' · ')}
                </div>
              )}
              {parsedPreview.subjects.map((sub, i) => (
                <div key={i} class="space-y-1">
                  <div class="font-semibold text-content-primary">
                    {sub.name} ({sub.topics.length} tópicos)
                  </div>
                  <ul class="pl-4 list-disc text-content-secondary space-y-1">
                    {sub.topics.slice(0, 5).map((top, j) => (
                      <li key={j}>
                        {top.code ? `${top.code} ` : ''}
                        {top.name}
                      </li>
                    ))}
                    {sub.topics.length > 5 && (
                      <li class="text-content-secondary italic">
                        + {sub.topics.length - 5} tópicos...
                      </li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {/* Ações do Modal */}
          <div class="flex justify-end gap-2 pt-2 border-t border-border-subtle">
            <Button variant="ghost" onClick={() => setImportModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={!parsedPreview || parsedPreview.totalTopics === 0}
              onClick={handleConfirmImport}
            >
              Confirmar e criar tópicos
            </Button>
          </div>
        </div>
      </Dialog>

      <PostEditalDiffModal
        open={postEditalOpen}
        onClose={() => setPostEditalOpen(false)}
        existingSubjects={subjects}
        equivalences={postEditalContext?.equivalences}
        sessions={postEditalContext?.sessions}
        questions={postEditalContext?.questions}
        blueprintSubjects={postEditalContext?.blueprintSubjects}
        daysToExam={postEditalContext?.daysToExam}
        weeklyAvailableMinutes={postEditalContext?.weeklyAvailableMinutes}
        onImportDeltaTopics={(deltaSubjects: ParsedSyllabusSubject[]) => {
          onImportParsedSyllabus?.({
            subjects: deltaSubjects,
            totalSubjects: deltaSubjects.length,
            totalTopics: deltaSubjects.reduce((sum, s) => sum + s.topics.length, 0),
            warnings: [],
          });
        }}
      />
    </div>
  );
}
