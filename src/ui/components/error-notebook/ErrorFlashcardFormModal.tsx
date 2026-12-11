import { useEffect, useState } from 'preact/hooks';
import type {
  ErrorFlashcard,
  ErrorFlashcardDifficulty,
  ErrorFlashcardQuestionType,
} from '../../../core/types.js';
import {
  getTopicRecurrenceKey,
  normalizeFlashcardTags,
  type CreateFlashcardInput,
  type UpdateFlashcardInput,
} from '../../../domain/notebook/error-notebook-engine.js';
import { KNOWN_BANCAS } from '../../../domain/questions/bancas.js';
import { Button } from '../../primitives/button.js';
import { Dialog } from '../../primitives/dialog.js';
import { Icon } from '../../primitives/icon.js';
import { InputField, TextareaField } from '../../primitives/input-field.js';
import { SelectField } from '../../primitives/select-field.js';
import { ErrorFlashcardImagePreview } from './ErrorFlashcardImagePreview.js';
import {
  DIFFICULTY_OPTIONS,
  ERROR_CATEGORY_LABELS,
  MULTIPLE_CHOICE_CODES,
  QUESTION_TYPE_OPTIONS,
  TRUE_FALSE_OPTIONS,
} from './error-notebook-constants.js';

export interface ErrorNotebookSubject {
  id: string;
  name: string;
  topics: Array<{ id: string; name: string }>;
}

export interface ErrorFlashcardFormInitialDraft {
  subjectId?: string;
  topicId?: string;
  errorCategory?: string;
  questionId?: string | null;
}

export interface ErrorFlashcardFormModalProps {
  open: boolean;
  onClose: () => void;
  subjects: ErrorNotebookSubject[];
  editingCard?: ErrorFlashcard | null;
  initialDraft?: ErrorFlashcardFormInitialDraft | null;
  availableTags: string[];
  recurrenceMap: Map<string, number>;
  todayDate?: string;
  onCreate: (input: CreateFlashcardInput) => void;
  onUpdate?: (cardId: string, patch: UpdateFlashcardInput) => void;
  onSaveCardImage?: (
    blob: Blob
  ) => Promise<{ imageId: string; width: number; height: number } | null>;
  onLoadCardImage?: (imageId: string) => Promise<Blob | null>;
  onDeleteCardImage?: (imageId: string) => Promise<void>;
}

export function ErrorFlashcardFormModal({
  open,
  onClose,
  subjects,
  editingCard = null,
  initialDraft = null,
  availableTags,
  recurrenceMap,
  todayDate,
  onCreate,
  onUpdate,
  onSaveCardImage,
  onLoadCardImage,
  onDeleteCardImage,
}: ErrorFlashcardFormModalProps) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [topicId, setTopicId] = useState(subjects[0]?.topics[0]?.id || '');
  const [errorCategory, setErrorCategory] = useState('desatencao');
  const [difficulty, setDifficulty] = useState<ErrorFlashcardDifficulty>('medium');
  const [errorDate, setErrorDate] = useState(todayDate || '');
  const [banca, setBanca] = useState('');
  const [reference, setReference] = useState('');
  const [statementSummary, setStatementSummary] = useState('');
  const [bancaTrap, setBancaTrap] = useState('');
  const [correctConcept, setCorrectConcept] = useState('');
  const [questionType, setQuestionType] = useState<ErrorFlashcardQuestionType>('open');
  const [alternatives, setAlternatives] = useState<string[]>(['', '', '', '', '']);
  const [correctOption, setCorrectOption] = useState<string>('');
  const [markedOption, setMarkedOption] = useState<string>('');
  const [tagsText, setTagsText] = useState('');
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [imageId, setImageId] = useState<string | null>(null);
  const [imageWidth, setImageWidth] = useState<number | null>(null);
  const [imageHeight, setImageHeight] = useState<number | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState('');
  const [removedOriginalImageId, setRemovedOriginalImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState('');
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSubmitAttempted(false);
    setImageError('');
    setPendingBlob(null);
    setRemovedOriginalImageId(null);

    if (editingCard) {
      setSubjectId(editingCard.subjectId);
      setTopicId(editingCard.topicId);
      setErrorCategory(editingCard.errorCategory || 'desatencao');
      setDifficulty(editingCard.difficulty || 'medium');
      setErrorDate(editingCard.errorDate || editingCard.createdAt.slice(0, 10));
      setBanca(editingCard.banca || '');
      setReference(editingCard.reference || '');
      setStatementSummary(editingCard.statementSummary || '');
      setBancaTrap(editingCard.bancaTrap || '');
      setCorrectConcept(editingCard.correctConcept || '');
      setQuestionType(editingCard.questionType || 'open');
      setAlternatives(MULTIPLE_CHOICE_CODES.map((_, idx) => editingCard.alternatives?.[idx] || ''));
      setCorrectOption(editingCard.correctOption || '');
      setMarkedOption(editingCard.markedOption || '');
      setTagsText((editingCard.tags || []).join(', '));
      setQuestionId(editingCard.questionId || null);
      setImageId(editingCard.imageId || null);
      setImageWidth(editingCard.imageWidth ?? null);
      setImageHeight(editingCard.imageHeight ?? null);
      return;
    }

    const initialSubj = subjects.find(s => s.id === initialDraft?.subjectId) || subjects[0] || null;
    const initialTopic =
      initialSubj?.topics.find(t => t.id === initialDraft?.topicId) ||
      initialSubj?.topics[0] ||
      null;
    setSubjectId(initialSubj?.id || '');
    setTopicId(initialTopic?.id || '');
    setErrorCategory(
      initialDraft?.errorCategory && ERROR_CATEGORY_LABELS[initialDraft.errorCategory]
        ? initialDraft.errorCategory
        : 'desatencao'
    );
    setDifficulty('medium');
    setErrorDate(todayDate || '');
    setBanca('');
    setReference('');
    setStatementSummary('');
    setBancaTrap('');
    setCorrectConcept('');
    setQuestionType('open');
    setAlternatives(['', '', '', '', '']);
    setCorrectOption('');
    setMarkedOption('');
    setTagsText('');
    setQuestionId(initialDraft?.questionId || null);
    setImageId(null);
    setImageWidth(null);
    setImageHeight(null);
  }, [open, editingCard, initialDraft, subjects, todayDate]);

  useEffect(() => {
    if (!pendingBlob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setPendingPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(pendingBlob);
    setPendingPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingBlob]);

  const currentTopics = subjects.find(s => s.id === subjectId)?.topics || [];
  const recurrenceCountBeforeEdit =
    recurrenceMap.get(getTopicRecurrenceKey(subjectId, topicId)) || 0;
  const samePairAsEditing =
    editingCard && editingCard.subjectId === subjectId && editingCard.topicId === topicId;
  const existingTopicErrors = Math.max(0, recurrenceCountBeforeEdit - (samePairAsEditing ? 1 : 0));

  const hasVisualQuestion = Boolean(pendingBlob || imageId);
  const missingStatement = !statementSummary.trim() && !hasVisualQuestion;
  const missingConcept = !correctConcept.trim();
  const missingCorrectOption = questionType !== 'open' && !correctOption;

  const currentTags = normalizeFlashcardTags(tagsText);
  const suggestedTags = availableTags
    .filter(tag => !currentTags.some(used => used.toLowerCase() === tag.toLowerCase()))
    .slice(0, 10);

  function handleSubjectChange(nextSubjId: string) {
    setSubjectId(nextSubjId);
    const subj = subjects.find(s => s.id === nextSubjId);
    setTopicId(subj?.topics[0]?.id || '');
  }

  function handleQuestionTypeChange(nextType: ErrorFlashcardQuestionType) {
    setQuestionType(nextType);
    if (nextType === 'open') {
      setCorrectOption('');
      setMarkedOption('');
    } else if (nextType === 'true_false') {
      if (!['C', 'E'].includes(correctOption)) setCorrectOption('');
      if (!['C', 'E'].includes(markedOption)) setMarkedOption('');
    } else if (nextType === 'multiple_choice') {
      if (!MULTIPLE_CHOICE_CODES.includes(correctOption as any)) setCorrectOption('');
      if (!MULTIPLE_CHOICE_CODES.includes(markedOption as any)) setMarkedOption('');
    }
  }

  function handlePickImageFile(file: File | Blob | null | undefined) {
    if (!file || !String((file as File).type || '').startsWith('image/')) return;
    setImageError('');
    setPendingBlob(file);
  }

  function handleRemoveImage() {
    if (imageId && !editingCard) {
      onDeleteCardImage?.(imageId).catch(() => {});
    }
    if (editingCard?.imageId) {
      setRemovedOriginalImageId(editingCard.imageId);
    }
    setPendingBlob(null);
    setImageId(null);
    setImageWidth(null);
    setImageHeight(null);
  }

  async function handleSubmit() {
    if (missingStatement || missingConcept || missingCorrectOption) {
      setSubmitAttempted(true);
      if (typeof document !== 'undefined') {
        const focusId = missingStatement ? 'errCardStatement' : 'errCardConcept';
        document.getElementById(focusId)?.focus();
      }
      return;
    }

    let nextImageId = imageId;
    let nextWidth = imageWidth;
    let nextHeight = imageHeight;

    if (pendingBlob && onSaveCardImage) {
      const saved = await onSaveCardImage(pendingBlob);
      if (!saved) {
        setImageError('Não foi possível salvar a imagem neste navegador.');
        return;
      }
      if (editingCard?.imageId && editingCard.imageId !== saved.imageId) {
        onDeleteCardImage?.(editingCard.imageId).catch(() => {});
      }
      nextImageId = saved.imageId;
      nextWidth = saved.width;
      nextHeight = saved.height;
    } else if (removedOriginalImageId && !nextImageId) {
      onDeleteCardImage?.(removedOriginalImageId).catch(() => {});
    }

    const parsedTags = normalizeFlashcardTags(tagsText);
    const cleanedAlts =
      questionType === 'multiple_choice' ? alternatives.map(item => item.trim()) : undefined;

    if (editingCard && onUpdate) {
      onUpdate(editingCard.id, {
        subjectId,
        topicId,
        statementSummary: statementSummary.trim(),
        bancaTrap: bancaTrap.trim() || undefined,
        correctConcept: correctConcept.trim(),
        errorCategory,
        reference: reference.trim() || null,
        banca: banca.trim() || null,
        questionType,
        alternatives: cleanedAlts,
        correctOption: questionType === 'open' ? null : correctOption || null,
        markedOption: questionType === 'open' ? null : markedOption || null,
        difficulty,
        tags: parsedTags,
        errorDate: errorDate || null,
        imageId: nextImageId,
        imageWidth: nextWidth,
        imageHeight: nextHeight,
      });
    } else {
      onCreate({
        subjectId,
        topicId,
        questionId,
        statementSummary: statementSummary.trim(),
        bancaTrap: bancaTrap.trim() || undefined,
        correctConcept: correctConcept.trim(),
        errorCategory,
        reference: reference.trim() || null,
        banca: banca.trim() || null,
        questionType,
        alternatives: cleanedAlts,
        correctOption: questionType === 'open' ? null : correctOption || null,
        markedOption: questionType === 'open' ? null : markedOption || null,
        difficulty,
        tags: parsedTags,
        errorDate: errorDate || undefined,
        imageId: nextImageId,
        imageWidth: nextWidth,
        imageHeight: nextHeight,
        todayDate,
      });
    }
    onClose();
  }

  const isDirty = Boolean(
    statementSummary.trim() || correctConcept.trim() || bancaTrap.trim() || pendingBlob
  );

  const optionChoices =
    questionType === 'true_false'
      ? TRUE_FALSE_OPTIONS
      : MULTIPLE_CHOICE_CODES.map(code => ({ code, label: code }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      closeOnBackdropClick={!isDirty}
      maxWidth="xl"
      title={editingCard ? 'Editar card de erro' : 'Novo card de erro e flashcard'}
      footer={
        <div class="flex justify-end gap-2 w-full">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {editingCard ? 'Salvar alterações' : 'Salvar flashcard'}
          </Button>
        </div>
      }
    >
      <div
        class="space-y-4 text-sm"
        onPaste={e => {
          const item = Array.from((e as ClipboardEvent).clipboardData?.items || []).find(entry =>
            entry.type.startsWith('image/')
          );
          if (item) {
            e.preventDefault();
            handlePickImageFile(item.getAsFile());
          }
        }}
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SelectField
            id="errCardSubject"
            label="Disciplina:"
            fullWidth
            value={subjectId}
            onChange={e => handleSubjectChange((e.target as HTMLSelectElement).value)}
            options={subjects.map(s => ({ value: s.id, label: s.name }))}
          />

          <div>
            <SelectField
              id="errCardTopic"
              label="Tópico:"
              fullWidth
              value={topicId}
              onChange={e => setTopicId((e.target as HTMLSelectElement).value)}
              options={
                currentTopics.length === 0
                  ? [{ value: '', label: 'Sem tópico específico' }]
                  : currentTopics.map(t => ({ value: t.id, label: t.name }))
              }
            />
            {existingTopicErrors > 0 && (
              <p class="text-xs text-amber font-medium mt-1 m-0" role="status">
                Recorrente: este será o {existingTopicErrors + 1}º erro neste tópico.
              </p>
            )}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SelectField
            id="errCardCategory"
            label="Motivo do erro:"
            fullWidth
            value={errorCategory}
            onChange={e => setErrorCategory((e.target as HTMLSelectElement).value)}
            options={Object.entries(ERROR_CATEGORY_LABELS).map(([k, label]) => ({
              value: k,
              label,
            }))}
          />

          <SelectField
            id="errCardDifficulty"
            label="Dificuldade:"
            fullWidth
            value={difficulty}
            onChange={e =>
              setDifficulty((e.target as HTMLSelectElement).value as ErrorFlashcardDifficulty)
            }
            options={DIFFICULTY_OPTIONS.map(opt => ({ value: opt.value, label: opt.label }))}
          />

          <InputField
            id="errCardDate"
            label="Data do erro:"
            type="date"
            fullWidth
            value={errorDate}
            onInput={e => setErrorDate((e.target as HTMLInputElement).value)}
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <InputField
              id="errCardBanca"
              label="Banca (opcional):"
              type="text"
              list="errCardBancasList"
              placeholder="Ex.: FGV, Cebraspe, FCC"
              fullWidth
              value={banca}
              onInput={e => setBanca((e.target as HTMLInputElement).value)}
            />
            <datalist id="errCardBancasList">
              {KNOWN_BANCAS.map(b => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <InputField
            id="errCardReference"
            label="Referência normativa / ID da questão (opcional):"
            type="text"
            placeholder="Ex.: CF art. 37 §6º, Súmula 473 STF ou TEC #123456"
            fullWidth
            value={reference}
            onInput={e => setReference((e.target as HTMLInputElement).value)}
          />
        </div>

        <TextareaField
          id="errCardStatement"
          label="Enunciado / contexto da questão:*"
          fullWidth
          textareaClassName="h-20"
          aria-describedby={submitAttempted && missingStatement ? 'errCardRequiredHint' : undefined}
          error={
            submitAttempted && missingStatement
              ? 'Informe o enunciado ou anexe uma imagem.'
              : undefined
          }
          placeholder="Ex.: Em contratos administrativos, a alteração unilateral quantitativa pode ultrapassar 25%?"
          value={statementSummary}
          onInput={e => setStatementSummary((e.target as HTMLTextAreaElement).value)}
        />

        {onSaveCardImage && (
          <div
            class="rounded-default border border-dashed border-border-default bg-surface-subtle p-3 space-y-2 text-xs"
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              handlePickImageFile((e as DragEvent).dataTransfer?.files?.[0]);
            }}
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-content-secondary inline-flex items-center gap-1.5">
                <Icon name="photo" size={14} class="shrink-0" />
                <span>Print da questão (opcional): cole com Ctrl+V, arraste ou selecione</span>
              </span>
              <div class="flex items-center gap-2">
                <label class="btn btn-secondary btn-small cursor-pointer" for="errCardImageFile">
                  Escolher imagem
                </label>
                <input
                  id="errCardImageFile"
                  type="file"
                  accept="image/*"
                  class="sr-only"
                  onChange={e => handlePickImageFile((e.target as HTMLInputElement).files?.[0])}
                />
                {(pendingPreviewUrl || imageId) && (
                  <Button variant="danger" size="small" onClick={handleRemoveImage}>
                    Remover imagem
                  </Button>
                )}
              </div>
            </div>
            {pendingPreviewUrl ? (
              <img
                src={pendingPreviewUrl}
                alt="Prévia da imagem anexada"
                class="max-h-48 max-w-full rounded border border-border-default bg-surface-card"
              />
            ) : (
              <ErrorFlashcardImagePreview
                imageId={imageId}
                onLoadCardImage={onLoadCardImage}
                className="max-h-48 max-w-full rounded border border-border-default bg-surface-card"
              />
            )}
            {imageError && <p class="text-red m-0">{imageError}</p>}
          </div>
        )}

        <div class="space-y-3 rounded-default border border-border-default bg-surface-subtle p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold text-content-primary">
              Alternativas para treino ativo no flashcard
            </span>
            <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de questão">
              {QUESTION_TYPE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={questionType === opt.value}
                  onClick={() => handleQuestionTypeChange(opt.value)}
                  class={`px-2.5 py-1.5 rounded text-xs font-medium border cursor-pointer transition-colors ${
                    questionType === opt.value
                      ? 'border-accent bg-info-bg text-brand-secondary font-semibold'
                      : 'border-border-default bg-surface-card text-content-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {questionType === 'multiple_choice' && (
            <div class="space-y-1.5">
              {MULTIPLE_CHOICE_CODES.map((code, idx) => (
                <div key={code} class="flex items-center gap-2">
                  <span class="w-6 text-center text-xs font-bold text-brand-secondary">{code}</span>
                  <InputField
                    id={`errCardAlt${code}`}
                    label={`Alternativa ${code}`}
                    hideLabel
                    size="compact"
                    fullWidth
                    placeholder={`Texto da alternativa ${code} (opcional se estiver no print)`}
                    value={alternatives[idx]}
                    onInput={e => {
                      const next = [...alternatives];
                      next[idx] = (e.target as HTMLInputElement).value;
                      setAlternatives(next);
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {questionType !== 'open' && (
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div class="space-y-1">
                <span class="block text-xs font-semibold text-green">Gabarito oficial *</span>
                <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Gabarito oficial">
                  {optionChoices.map(opt => (
                    <button
                      key={opt.code}
                      type="button"
                      role="radio"
                      aria-checked={correctOption === opt.code}
                      onClick={() => setCorrectOption(opt.code)}
                      class={`min-h-control px-3 py-1 rounded text-xs font-semibold border cursor-pointer ${
                        correctOption === opt.code
                          ? 'border-green bg-green-bg text-green'
                          : 'border-border-default bg-surface-card text-content-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {submitAttempted && missingCorrectOption && (
                  <p class="text-xs text-red m-0" role="alert">
                    Selecione o gabarito.
                  </p>
                )}
              </div>

              <div class="space-y-1">
                <span class="block text-xs font-semibold text-red">Eu marquei no dia do erro</span>
                <div
                  class="flex flex-wrap gap-1.5"
                  role="radiogroup"
                  aria-label="Alternativa marcada no erro"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={markedOption === ''}
                    onClick={() => setMarkedOption('')}
                    class={`min-h-control px-2.5 py-1 rounded text-xs border cursor-pointer ${
                      markedOption === ''
                        ? 'border-accent bg-info-bg text-brand-secondary font-semibold'
                        : 'border-border-default bg-surface-card text-content-secondary'
                    }`}
                  >
                    Não lembro
                  </button>
                  {optionChoices.map(opt => (
                    <button
                      key={opt.code}
                      type="button"
                      role="radio"
                      aria-checked={markedOption === opt.code}
                      onClick={() => setMarkedOption(opt.code)}
                      class={`min-h-control px-3 py-1 rounded text-xs font-semibold border cursor-pointer ${
                        markedOption === opt.code
                          ? 'border-red bg-red-bg text-red'
                          : 'border-border-default bg-surface-card text-content-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <TextareaField
          id="errCardTrap"
          label="Pegadinha da banca / raciocínio errado (opcional):"
          fullWidth
          textareaClassName="h-16"
          placeholder="Ex.: Confundir reforma de edifício (até 50%) com compras comuns de bens e serviços (limite de 25%)."
          value={bancaTrap}
          onInput={e => setBancaTrap((e.target as HTMLTextAreaElement).value)}
        />

        <TextareaField
          id="errCardConcept"
          label="Conceito correto / fundamento:*"
          fullWidth
          textareaClassName="h-20"
          aria-describedby={submitAttempted && missingConcept ? 'errCardRequiredHint' : undefined}
          error={submitAttempted && missingConcept ? 'Informe o fundamento correto.' : undefined}
          placeholder="Ex.: Não, para compras comuns o limite é estrito em 25%. Apenas reformas admitem até 50% (Lei 14.133/21)."
          value={correctConcept}
          onInput={e => setCorrectConcept((e.target as HTMLTextAreaElement).value)}
        />

        <div class="space-y-2">
          <InputField
            id="errCardTags"
            label="Tags (separe por vírgula):"
            type="text"
            placeholder="Ex.: lei seca, exceção, jurisprudência"
            fullWidth
            value={tagsText}
            onInput={e => setTagsText((e.target as HTMLInputElement).value)}
          />
          {suggestedTags.length > 0 && (
            <div class="flex flex-wrap gap-1.5" aria-label="Sugestões de tags">
              {suggestedTags.map(tag => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagsText([...currentTags, tag].join(', '))}
                  class="text-xs px-2 py-0.5 rounded border border-border-default bg-surface-subtle text-brand-secondary hover:border-accent cursor-pointer"
                >
                  + #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {(missingStatement || missingConcept || missingCorrectOption) && (
          <p
            id="errCardRequiredHint"
            class={`text-xs m-0 ${submitAttempted ? 'text-red' : 'text-content-secondary'}`}
            role={submitAttempted ? 'alert' : undefined}
          >
            Preencha enunciado (ou imagem), fundamento correto
            {questionType !== 'open' ? ' e gabarito' : ''} para salvar o card.
          </p>
        )}
      </div>
    </Dialog>
  );
}
