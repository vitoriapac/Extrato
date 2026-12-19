import { Collapsible } from '../primitives/collapsible.js';
import type { JSX } from 'preact';
import type { IdleTimerGuardianResult } from '../../domain/sessions/idle-timer-guardian.js';
import { parseQuickQuestionShorthand } from '../../domain/questions/quick-question-parser.js';
import { BottomSheet } from '../primitives/bottom-sheet.js';
import { Button } from '../primitives/button.js';
import { CountStepper } from '../primitives/count-stepper.js';
import { Icon } from '../primitives/icon.js';
import { InputField, TextareaField } from '../primitives/input-field.js';
import { SelectField, type SelectOption } from '../primitives/select-field.js';

export interface SessionBookmarkViewState {
  hidden: boolean;
  open: boolean;
  clearMarked: boolean;
  clearBtnHidden: boolean;
  resourceType: string;
  label: string;
  currentUnit: string;
  totalUnits: string;
  positionText: string;
}

export interface SessionModalSheetProps {
  open: boolean;
  sessionKey: number;
  restoreFocusOnClose?: boolean;
  activityHint: string;
  durationFormatted: string;
  durationMinutesValue: string;
  durationError?: string;
  /** Registro sem cronômetro: o tempo é obrigatório e "Descartar" vira "Cancelar". */
  manual?: boolean;
  /** A disciplina veio do plano de hoje, não de uma escolha do estudante. */
  suggestedFromPlan?: boolean;
  durationMinutesPlaceholder: string;
  subjectOptions: SelectOption[];
  topicOptions: SelectOption[];
  subjectId: string;
  topicId: string;
  activityType: string;
  resolvedValue: string;
  correctValue: string;
  quickShorthandValue?: string;
  guardianAlert?: IdleTimerGuardianResult | null;
  pagesReadValue: string;
  videoBlocksValue: string;
  difficultyValue: string;
  retentionValue: string;
  focusValue: string;
  energyValue: string;
  optionalOpen: boolean;
  notesValue: string;
  topicDone?: boolean;
  onTopicDoneChange?: (value: boolean) => void;
  bookmark: SessionBookmarkViewState;
  onDurationMinutesChange: (value: string) => void;
  onGuardianAdjust?: () => void;
  onQuickShorthandChange?: (value: string) => void;
  onSubjectChange: (subjectId: string) => void;
  onTopicChange: (topicId: string) => void;
  onActivityTypeChange: (type: string) => void;
  onResolvedChange: (value: string) => void;
  onCorrectChange: (value: string) => void;
  onPagesReadChange: (value: string) => void;
  onVideoBlocksChange: (value: string) => void;
  onDifficultyChange: (value: string) => void;
  onRetentionChange: (value: string) => void;
  onFocusChange: (value: string) => void;
  onEnergyChange: (value: string) => void;
  onOptionalToggle: (open: boolean) => void;
  onNotesChange: (value: string) => void;
  onBookmarkFieldChange: (
    field: 'resourceType' | 'label' | 'currentUnit' | 'totalUnits' | 'positionText',
    value: string
  ) => void;
  onBookmarkToggle: (open: boolean) => void;
  onBookmarkClear: () => void;
  onSkip: () => void;
  onDismiss: () => void;
  onSave: () => void;
}

const QUICK_DURATIONS = ['15', '30', '45', '60'];

const ACTIVITY_TYPE_OPTIONS: SelectOption[] = [
  { value: 'study', label: 'Estudo teórico' },
  { value: 'review', label: 'Revisão' },
  { value: 'questions', label: 'Questões' },
  { value: 'simulation', label: 'Simulado' },
];

const DIFFICULTY_OPTIONS: SelectOption[] = [
  { value: '', label: 'Ainda não avaliada' },
  { value: 'easy', label: 'Fácil' },
  { value: 'medium', label: 'Média' },
  { value: 'hard', label: 'Difícil' },
];

const RETENTION_OPTIONS: SelectOption[] = [
  { value: '', label: 'Prefiro não avaliar agora' },
  { value: 'easy', label: 'Lembrei com facilidade' },
  { value: 'effortful', label: 'Lembrei com esforço' },
  { value: 'unable', label: 'Não consegui lembrar' },
];

const BOOKMARK_RESOURCE_OPTIONS: SelectOption[] = [
  { value: 'pdf', label: 'PDF' },
  { value: 'video', label: 'Videoaula' },
  { value: 'law', label: 'Lei seca' },
  { value: 'other', label: 'Outro' },
];

const FOCUS_OPTIONS: SelectOption[] = [
  { value: '', label: 'Não informado' },
  { value: 'deep', label: 'Profundo' },
  { value: 'normal', label: 'Normal' },
  { value: 'distracted', label: 'Distraído' },
];

const ENERGY_OPTIONS: SelectOption[] = [
  { value: '', label: 'Não informado' },
  { value: 'high', label: 'Alta' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Cansado' },
];

export function SessionModalSheet({
  open,
  sessionKey,
  restoreFocusOnClose = true,
  activityHint,
  durationFormatted,
  durationMinutesValue,
  durationError,
  manual = false,
  suggestedFromPlan = false,
  durationMinutesPlaceholder,
  subjectOptions,
  topicOptions,
  subjectId,
  topicId,
  activityType,
  resolvedValue,
  correctValue,
  quickShorthandValue = '',
  guardianAlert = null,
  pagesReadValue,
  videoBlocksValue,
  difficultyValue,
  retentionValue,
  focusValue,
  energyValue,
  optionalOpen,
  notesValue,
  topicDone = false,
  onTopicDoneChange = () => {},
  bookmark,
  onDurationMinutesChange,
  onGuardianAdjust = () => {},
  onQuickShorthandChange = () => {},
  onSubjectChange,
  onTopicChange,
  onActivityTypeChange,
  onResolvedChange,
  onCorrectChange,
  onPagesReadChange,
  onVideoBlocksChange,
  onDifficultyChange,
  onRetentionChange,
  onFocusChange,
  onEnergyChange,
  onOptionalToggle,
  onNotesChange,
  onBookmarkFieldChange,
  onBookmarkToggle,
  onBookmarkClear,
  onSkip,
  onDismiss,
  onSave,
}: SessionModalSheetProps): JSX.Element {
  const hasFieldGroup = (groups: string) => groups.split(/\s+/).includes(activityType || 'study');
  const parsedResolved = Number(resolvedValue);
  const parsedCorrect = Number(correctValue);
  const hasQuestionCountError =
    resolvedValue !== '' &&
    correctValue !== '' &&
    Number.isFinite(parsedResolved) &&
    Number.isFinite(parsedCorrect) &&
    parsedCorrect > parsedResolved;
  const shorthandPreview = quickShorthandValue.trim()
    ? parseQuickQuestionShorthand(quickShorthandValue)
    : null;

  const difficultyFields = (
    <section
      class="session-activity-fields"
      data-session-fields="study questions"
      hidden={!hasFieldGroup('study questions')}
      aria-labelledby="sessionDifficultyTitle"
    >
      <h4 id="sessionDifficultyTitle">Como foi?</h4>
      <SelectField
        id="sessionModalDifficulty"
        label="O conteúdo foi"
        aria-label="Dificuldade percebida na sessão"
        fullWidth
        className="w-full min-w-0"
        options={DIFFICULTY_OPTIONS}
        value={difficultyValue}
        onChange={e => onDifficultyChange(e.currentTarget.value)}
      />
    </section>
  );

  const targetFields = (
    <>
      <SelectField
        id="sessionModalSubject"
        label="Disciplina"
        aria-label="Disciplina da sessão"
        hint={
          suggestedFromPlan
            ? 'Sugestão do plano de hoje. Troque se estudou outra coisa.'
            : undefined
        }
        fullWidth
        options={subjectOptions}
        value={subjectId}
        onChange={e => onSubjectChange(e.currentTarget.value)}
      />

      <SelectField
        id="sessionModalTopic"
        label="Tópico"
        aria-label="Tópico da sessão"
        fullWidth
        options={topicOptions}
        value={topicId}
        onChange={e => onTopicChange(e.currentTarget.value)}
      />

      <SelectField
        id="sessionModalType"
        label="Atividade"
        aria-label="Tipo da sessão"
        fullWidth
        options={ACTIVITY_TYPE_OPTIONS}
        value={activityType}
        onChange={e => onActivityTypeChange(e.currentTarget.value)}
      />
    </>
  );
  return (
    <BottomSheet
      id="sessionModalOverlay"
      open={open}
      onClose={onDismiss}
      restoreFocusOnClose={restoreFocusOnClose}
      maxWidth="lg"
      title={manual ? 'Registrar sessão manual' : 'Registrar sessão de estudo'}
      titleId="sessionModalTitle"
      description={activityHint}
      descriptionId="sessionModalActivityHint"
      className={open ? 'show' : ''}
      onKeyDown={event => {
        const target = event.target as HTMLElement | null;
        if (
          event.key === 'Enter' &&
          !hasQuestionCountError &&
          (event.ctrlKey || event.metaKey || target?.id === 'sessionModalQuickShorthand')
        ) {
          event.preventDefault();
          onSave();
        }
      }}
      footer={
        <>
          <Button id="sessionModalSkipBtn" variant="ghost" size="small" onClick={onSkip}>
            {manual ? 'Cancelar' : 'Descartar sessão'}
          </Button>
          <Button
            id="sessionModalSaveBtn"
            variant="primary"
            className="modal-primary-action"
            disabled={hasQuestionCountError}
            onClick={onSave}
          >
            Salvar sessão
          </Button>
        </>
      }
    >
      <div key={sessionKey} class="min-w-0">
        <div class="session-modal-duration-row">
          {!manual && (
            <p class="session-modal-duration">
              Tempo registrado: <strong id="sessionModalDuration">{durationFormatted}</strong>
            </p>
          )}
          <InputField
            id="sessionModalDurationMinutes"
            label={manual ? 'Tempo estudado (min)' : 'Corrigir tempo (min)'}
            error={durationError}
            required={manual}
            inputMode="numeric"
            className={manual ? '' : 'session-modal-duration-adjust'}
            inputClassName="session-detail-control"
            size={manual ? 'default' : 'compact'}
            fullWidth={manual}
            type="number"
            aria-label="Duração em minutos"
            min={1}
            max={720}
            step={1}
            placeholder={durationMinutesPlaceholder}
            value={durationMinutesValue}
            onInput={e => onDurationMinutesChange(e.currentTarget.value)}
          />
          {manual && (
            <div class="grid grid-cols-4 gap-2 w-full" role="group" aria-label="Tempos comuns">
              {QUICK_DURATIONS.map(minutes => (
                <Button
                  key={minutes}
                  type="button"
                  size="small"
                  variant={durationMinutesValue === minutes ? 'primary' : 'secondary'}
                  aria-pressed={durationMinutesValue === minutes}
                  aria-label={`${minutes} minutos`}
                  onClick={() => onDurationMinutesChange(minutes)}
                >
                  {minutes}
                </Button>
              ))}
            </div>
          )}
        </div>

        {guardianAlert?.anomalous && (
          <div
            id="sessionGuardianAlert"
            role="alert"
            data-testid="session-guardian-alert"
            class="p-3 rounded-default border border-border-default bg-surface-subtle text-xs flex flex-wrap items-center justify-between gap-2 my-2"
          >
            <div class="flex items-start gap-2 min-w-0 flex-1">
              <Icon name="alert-triangle" size={16} class="shrink-0 mt-0.5" />
              <span class="text-content-primary">{guardianAlert.message}</span>
            </div>
            <Button
              id="sessionGuardianAdjustBtn"
              type="button"
              variant="secondary"
              size="small"
              onClick={onGuardianAdjust}
            >
              Ajustar para {guardianAlert.suggestedMinutes} min
            </Button>
          </div>
        )}

        <div class="session-modal-fields">
          {(() => {
            // Sessão vinda do plano já sabe o que foi estudado: mostra uma linha e deixa trocar.
            if (manual || !subjectId || !topicId) return targetFields;
            const label = (options: SelectOption[], value: string) =>
              options.find(option => option.value === value)?.label || '';
            return (
              <Collapsible
                className="session-modal-target"
                density="compact"
                keepMounted
                {...{
                  title: [
                    label(subjectOptions, subjectId),
                    label(topicOptions, topicId),
                    label(ACTIVITY_TYPE_OPTIONS, activityType),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }}
                badge="Trocar"
              >
                {targetFields}
              </Collapsible>
            );
          })()}

          {activityType === 'study' && topicId && (
            <label class="session-topic-done">
              <input
                id="sessionModalTopicDone"
                type="checkbox"
                checked={topicDone}
                onChange={e => onTopicDoneChange(e.currentTarget.checked)}
              />
              <span>
                Terminei este tópico
                <small>
                  Marca como concluído e agenda as revisões espaçadas, a primeira para amanhã.
                </small>
              </span>
            </label>
          )}

          <section
            class="session-activity-fields"
            data-session-fields="questions"
            hidden={!hasFieldGroup('questions')}
            aria-labelledby="sessionQuestionsTitle"
          >
            <h4 id="sessionQuestionsTitle">Resultado das questões</h4>
            <div class="mb-2 text-xs">
              <InputField
                id="sessionModalQuickShorthand"
                label="Atalho expresso (opcional)"
                size="compact"
                fullWidth
                inputClassName="session-detail-control"
                type="text"
                aria-label="Preenchimento rápido de questões"
                placeholder="Ex.: 25/21 fgv 2b"
                value={quickShorthandValue}
                onInput={e => onQuickShorthandChange(e.currentTarget.value)}
              />
              <small class="block mt-1 text-content-secondary">
                {shorthandPreview?.ok
                  ? `${shorthandPreview.resolved} questões · ${shorthandPreview.correct} acertos${shorthandPreview.banca ? ` · ${shorthandPreview.banca}` : ''}${shorthandPreview.blank != null ? ` · ${shorthandPreview.blank} brancos` : ''}`
                  : 'Formato: questões/acertos banca brancos (ex.: 25/21 fgv 2b)'}
              </small>
            </div>
            <div class="session-question-fields">
              <InputField
                id="sessionModalResolved"
                label="Questões resolvidas"
                size="compact"
                fullWidth
                inputClassName="session-detail-control"
                type="number"
                aria-label="Questões resolvidas"
                placeholder="Quantidade"
                min={0}
                inputMode="numeric"
                value={resolvedValue}
                onInput={e => onResolvedChange(e.currentTarget.value)}
              />
              <CountStepper
                label="Questões resolvidas"
                value={resolvedValue}
                onChange={onResolvedChange}
              />
              <InputField
                id="sessionModalCorrect"
                label="Acertos"
                size="compact"
                fullWidth
                inputClassName="session-detail-control"
                type="number"
                aria-label="Quantidade de acertos"
                aria-invalid={hasQuestionCountError || undefined}
                aria-describedby={hasQuestionCountError ? 'sessionModalQuestionError' : undefined}
                placeholder="Quantidade"
                min={0}
                inputMode="numeric"
                value={correctValue}
                onInput={e => onCorrectChange(e.currentTarget.value)}
              />
              <CountStepper label="Acertos" value={correctValue} onChange={onCorrectChange} />
            </div>
            {hasQuestionCountError ? (
              <small id="sessionModalQuestionError" class="block text-red mt-1" role="alert">
                Acertos não podem ser maiores que as questões resolvidas.
              </small>
            ) : (
              <small>Os erros são calculados pela diferença entre questões e acertos.</small>
            )}
          </section>

          {!manual && difficultyFields}

          <section
            class="session-activity-fields"
            data-session-fields="review"
            hidden={!hasFieldGroup('review')}
            aria-labelledby="sessionReviewTitle"
          >
            <h4 id="sessionReviewTitle">Quanto você lembrou do conteúdo?</h4>
            <SelectField
              id="sessionModalRetention"
              label="Sua percepção na revisão"
              aria-label="Retenção percebida na revisão"
              fullWidth
              options={RETENTION_OPTIONS}
              value={retentionValue}
              onChange={e => onRetentionChange(e.currentTarget.value)}
            />
          </section>

          <details
            class="session-activity-fields session-bookmark-fields"
            id="sessionBookmarkSection"
            hidden={bookmark.hidden}
            open={bookmark.open}
            data-clear={bookmark.clearMarked ? '1' : undefined}
            onToggle={e => onBookmarkToggle(e.currentTarget.open)}
          >
            <summary>
              <span>Onde você parou?</span>
              <Icon name="chevron-down" size={16} class="guided-disclosure-chevron" />
            </summary>
            <SelectField
              id="sessionBookmarkType"
              label="Material"
              aria-label="Tipo do material"
              fullWidth
              options={BOOKMARK_RESOURCE_OPTIONS}
              value={bookmark.resourceType}
              onChange={e => onBookmarkFieldChange('resourceType', e.currentTarget.value)}
            />
            <InputField
              id="sessionBookmarkLabel"
              label="Nome do material"
              size="compact"
              fullWidth
              inputClassName="session-detail-control"
              type="text"
              maxLength={120}
              placeholder="Ex.: Aula 03 - SFN.pdf"
              value={bookmark.label}
              onInput={e => onBookmarkFieldChange('label', e.currentTarget.value)}
            />
            <div class="session-question-fields">
              <InputField
                id="sessionBookmarkCurrent"
                label="Página ou aula"
                size="compact"
                fullWidth
                inputClassName="session-detail-control"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Ex.: 42"
                value={bookmark.currentUnit}
                onInput={e => onBookmarkFieldChange('currentUnit', e.currentTarget.value)}
              />
              <InputField
                id="sessionBookmarkTotal"
                label="Total"
                size="compact"
                fullWidth
                inputClassName="session-detail-control"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Ex.: 110"
                value={bookmark.totalUnits}
                onInput={e => onBookmarkFieldChange('totalUnits', e.currentTarget.value)}
              />
            </div>
            <InputField
              id="sessionBookmarkPosition"
              label="Posição"
              size="compact"
              fullWidth
              inputClassName="session-detail-control"
              type="text"
              maxLength={60}
              placeholder="Ex.: 18m30s ou Art. 37, § 6º"
              value={bookmark.positionText}
              onInput={e => onBookmarkFieldChange('positionText', e.currentTarget.value)}
            />
            <Button
              id="sessionBookmarkClearBtn"
              variant="ghost"
              size="small"
              hidden={bookmark.clearBtnHidden}
              disabled={bookmark.clearMarked}
              onClick={onBookmarkClear}
            >
              {bookmark.clearMarked ? 'Será removido ao salvar' : 'Limpar ponto de parada'}
            </Button>
          </details>

          <p
            class="session-activity-fields session-simulation-hint"
            data-session-fields="simulation"
            hidden={!hasFieldGroup('simulation')}
          >
            Depois de salvar o tempo, você irá para Simulados para registrar nota e desempenho por
            disciplina.
          </p>

          <details
            class="session-optional-fields"
            id="sessionOptionalFields"
            open={optionalOpen}
            onToggle={e => onOptionalToggle(e.currentTarget.open)}
          >
            <summary>
              <span>
                {manual
                  ? 'Mais detalhes (opcional)'
                  : hasFieldGroup('study')
                    ? 'Mais detalhes (páginas, aulas, energia e foco)'
                    : 'Mais detalhes (energia e foco)'}
              </span>
              <Icon name="chevron-down" size={16} class="guided-disclosure-chevron" />
            </summary>
            {manual && difficultyFields}
            <section
              class="session-activity-fields"
              data-session-fields="study"
              hidden={!hasFieldGroup('study')}
              aria-labelledby="sessionTheoryProgressTitle"
            >
              <h4 id="sessionTheoryProgressTitle">Avanço teórico (opcional)</h4>
              <div class="session-question-fields">
                <InputField
                  id="sessionModalPagesRead"
                  label="Páginas lidas"
                  size="compact"
                  fullWidth
                  inputClassName="session-detail-control"
                  type="number"
                  aria-label="Páginas lidas nesta sessão"
                  placeholder="Quantidade"
                  min={0}
                  inputMode="numeric"
                  value={pagesReadValue}
                  onInput={e => onPagesReadChange(e.currentTarget.value)}
                />
                <InputField
                  id="sessionModalVideoBlocks"
                  label="Blocos de aula"
                  size="compact"
                  fullWidth
                  inputClassName="session-detail-control"
                  type="number"
                  aria-label="Blocos de videoaula assistidos"
                  placeholder="Quantidade"
                  min={0}
                  inputMode="numeric"
                  value={videoBlocksValue}
                  onInput={e => onVideoBlocksChange(e.currentTarget.value)}
                />
              </div>
              <small>Acompanhe seu avanço em leitura de PDFs e blocos de videoaula.</small>
            </section>
            <section
              class="session-activity-fields"
              data-session-fields="study questions review simulation"
              aria-labelledby="sessionEnergyTitle"
            >
              <h4 id="sessionEnergyTitle">Energia e foco</h4>
              <div class="session-question-fields">
                <SelectField
                  id="sessionModalFocus"
                  label="Nível de foco"
                  aria-label="Nível de foco na sessão"
                  fullWidth
                  options={FOCUS_OPTIONS}
                  value={focusValue}
                  onChange={e => onFocusChange(e.currentTarget.value)}
                />
                <SelectField
                  id="sessionModalEnergy"
                  label="Nível de energia"
                  aria-label="Nível de energia na sessão"
                  fullWidth
                  options={ENERGY_OPTIONS}
                  value={energyValue}
                  onChange={e => onEnergyChange(e.currentTarget.value)}
                />
              </div>
            </section>
          </details>

          <TextareaField
            id="sessionModalNotes"
            label="Observação opcional"
            className="session-notes-label"
            textareaClassName="session-detail-control session-notes"
            fullWidth
            rows={2}
            aria-label="Observação da sessão"
            placeholder="Ex.: conceitos revistos, dúvidas ou próximos passos"
            value={notesValue}
            onInput={e => onNotesChange(e.currentTarget.value)}
          />
        </div>
      </div>
    </BottomSheet>
  );
}
