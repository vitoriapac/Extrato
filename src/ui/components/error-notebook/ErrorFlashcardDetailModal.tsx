import type { ErrorFlashcard } from '../../../core/types.js';
import {
  getCardIsLeech,
  getTopicRecurrenceKey,
} from '../../../domain/notebook/error-notebook-engine.js';
import { hasClozeTokens } from '../../../domain/notebook/cloze-parser.js';
import { Badge } from '../../primitives/badge.js';
import { Button } from '../../primitives/button.js';
import { Dialog } from '../../primitives/dialog.js';
import { ClozeTextRenderer } from './ClozeTextRenderer.js';
import { ErrorFlashcardImagePreview } from './ErrorFlashcardImagePreview.js';
import {
  DIFFICULTY_OPTIONS,
  ERROR_CATEGORY_LABELS,
  formatCardDateBr,
  formatOptionDisplay,
  getSelectableOptionsForCard,
} from './error-notebook-constants.js';

export interface ErrorFlashcardDetailModalProps {
  card: ErrorFlashcard | null;
  allCards: ErrorFlashcard[];
  recurrenceMap: Map<string, number>;
  resolveSubjectName: (subjectId: string) => string;
  resolveTopicName: (subjectId: string, topicId: string) => string;
  onClose: () => void;
  onEdit: (card: ErrorFlashcard) => void;
  onReviewSingle: (card: ErrorFlashcard) => void;
  onDelete: (cardId: string) => void;
  onSuspendCard?: (cardId: string) => void;
  onResumeCard?: (cardId: string) => void;
  onScheduleTopicReview?: (card: ErrorFlashcard) => void;
  onSelectCard: (card: ErrorFlashcard) => void;
  onLoadCardImage?: (imageId: string) => Promise<Blob | null>;
}

export function ErrorFlashcardDetailModal({
  card,
  allCards,
  recurrenceMap,
  resolveSubjectName,
  resolveTopicName,
  onClose,
  onEdit,
  onReviewSingle,
  onDelete,
  onSuspendCard,
  onResumeCard,
  onScheduleTopicReview,
  onSelectCard,
  onLoadCardImage,
}: ErrorFlashcardDetailModalProps) {
  if (!card) return null;

  const subjectName = resolveSubjectName(card.subjectId);
  const topicName = resolveTopicName(card.subjectId, card.topicId);
  const recurrence = recurrenceMap.get(getTopicRecurrenceKey(card.subjectId, card.topicId)) || 0;
  const difficultyMeta = DIFFICULTY_OPTIONS.find(d => d.value === (card.difficulty || 'medium'));
  const siblings = allCards.filter(
    item =>
      item.id !== card.id && item.subjectId === card.subjectId && item.topicId === card.topicId
  );
  const selectable =
    card.questionType && card.questionType !== 'open' ? getSelectableOptionsForCard(card) : [];
  const history = Array.isArray(card.reviewHistory) ? card.reviewHistory : [];

  return (
    <Dialog
      open={Boolean(card)}
      onClose={onClose}
      maxWidth="xl"
      title={topicName}
      description={subjectName}
      footer={
        <div class="w-full flex flex-wrap justify-between items-center gap-2">
          <Button
            variant="danger"
            size="small"
            iconLeft="trash"
            onClick={() => {
              onClose();
              onDelete(card.id);
            }}
          >
            Excluir
          </Button>
          <div class="flex flex-wrap gap-2">
            {card.status === 'suspended' && onResumeCard && (
              <Button
                variant="tonal"
                size="small"
                iconLeft="play"
                onClick={() => {
                  onClose();
                  onResumeCard(card.id);
                }}
              >
                Reativar card
              </Button>
            )}
            {card.status !== 'suspended' && onSuspendCard && (
              <Button
                variant="ghost"
                size="small"
                iconLeft="pause"
                onClick={() => {
                  onClose();
                  onSuspendCard(card.id);
                }}
              >
                Suspender card
              </Button>
            )}
            {getCardIsLeech(card) && onScheduleTopicReview && (
              <Button
                variant="tonal"
                size="small"
                iconLeft="calendar-plus"
                onClick={() => {
                  onClose();
                  onScheduleTopicReview(card);
                }}
              >
                Agendar revisão na Agenda
              </Button>
            )}
            <Button
              variant="secondary"
              size="small"
              iconLeft="cards"
              onClick={() => {
                onClose();
                onReviewSingle(card);
              }}
            >
              Revisar este
            </Button>
            <Button
              variant="primary"
              size="small"
              iconLeft="pencil"
              onClick={() => {
                onClose();
                onEdit(card);
              }}
            >
              Editar
            </Button>
          </div>
        </div>
      }
    >
      <div class="space-y-4 text-sm">
        <div class="flex flex-wrap items-center gap-1.5">
          {difficultyMeta && (
            <Badge variant={difficultyMeta.badgeVariant}>{difficultyMeta.label}</Badge>
          )}
          <Badge
            variant={
              card.status === 'mastered'
                ? 'success'
                : card.status === 'pending'
                  ? 'info'
                  : card.status === 'suspended'
                    ? 'default'
                    : 'warning'
            }
          >
            {card.status === 'mastered'
              ? 'Dominado'
              : card.status === 'pending'
                ? 'Pendente'
                : card.status === 'suspended'
                  ? 'Suspenso'
                  : 'Em fixação'}
          </Badge>
          {getCardIsLeech(card) && (
            <Badge variant="danger" icon="alert-circle">
              Gargalo ×{Math.max(4, Number(card.lapseCount) || 0)}
            </Badge>
          )}
          {card.errorCategory && (
            <Badge variant="default">
              {ERROR_CATEGORY_LABELS[card.errorCategory] || card.errorCategory}
            </Badge>
          )}
          {recurrence > 1 && (
            <Badge variant="danger" icon="repeat">
              Recorrente ×{recurrence}
            </Badge>
          )}
          {card.banca && <Badge variant="info">{card.banca}</Badge>}
          {card.reference && <Badge variant="default">{card.reference}</Badge>}
          {(card.tags || []).map(tag => (
            <span
              key={tag}
              class="text-xs px-2 py-0.5 rounded bg-surface-subtle border border-border-subtle text-brand-secondary font-medium"
            >
              #{tag}
            </span>
          ))}
        </div>

        <div class="space-y-1.5">
          <h4 class="text-xs font-semibold uppercase tracking-wider text-content-secondary m-0">
            Enunciado
          </h4>
          {card.questionType === 'cloze' ||
          hasClozeTokens(card.clozeText || card.statementSummary) ? (
            <ClozeTextRenderer
              text={card.clozeText || card.statementSummary}
              revealed={true}
              className="text-content-primary leading-relaxed whitespace-pre-wrap m-0"
            />
          ) : (
            <p class="text-content-primary leading-relaxed whitespace-pre-wrap m-0">
              {card.statementSummary || '—'}
            </p>
          )}
          <ErrorFlashcardImagePreview
            imageId={card.imageId}
            onLoadCardImage={onLoadCardImage}
            masks={card.imageMasks}
            masksRevealed={true}
          />
        </div>

        {selectable.length > 0 && (
          <div class="space-y-1.5">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-content-secondary m-0">
              Alternativas
            </h4>
            <ul class="m-0 p-0 list-none space-y-1 text-xs">
              {selectable.map(opt => {
                const isCorrect = opt.code === card.correctOption;
                const isMarked = opt.code === card.markedOption;
                return (
                  <li
                    key={opt.code}
                    class={`px-2.5 py-1.5 rounded border ${
                      isCorrect
                        ? 'border-green bg-green-bg text-content-primary'
                        : isMarked
                          ? 'border-red bg-red-bg text-content-primary'
                          : 'border-border-subtle bg-surface-subtle text-content-secondary'
                    }`}
                  >
                    <strong>{opt.code})</strong> {opt.label}
                    {isCorrect ? ' · Gabarito' : ''}
                    {isMarked && !isCorrect ? ' · Minha marcação' : ''}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {(card.bancaTrap || card.markedOption) && (
          <div class="rounded-default p-3 bg-amber-bg border border-border-subtle text-xs space-y-1">
            <span class="font-semibold text-amber block">
              Pegadinha / Meu raciocínio errado
              {card.markedOption
                ? ` (marquei ${formatOptionDisplay(card.questionType, card.markedOption)})`
                : ''}
            </span>
            <p class="text-content-primary leading-relaxed m-0">{card.bancaTrap || '—'}</p>
          </div>
        )}

        <div class="rounded-default p-3 bg-green-bg border border-border-subtle text-xs space-y-1">
          <span class="font-semibold text-green block">
            Gabarito / Fundamento correto
            {card.correctOption
              ? ` (${formatOptionDisplay(card.questionType, card.correctOption)})`
              : ''}
          </span>
          <p class="text-content-primary leading-relaxed whitespace-pre-wrap m-0">
            {card.correctConcept}
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-border-default">
          <div>
            <span class="font-semibold text-content-secondary block mb-1">Datas</span>
            <p class="text-content-primary m-0">
              Erro em {formatCardDateBr(card.errorDate || card.createdAt)} · Próxima revisão{' '}
              {formatCardDateBr(card.nextReviewDate)}
            </p>
          </div>
          <div>
            <span class="font-semibold text-content-secondary block mb-1">
              Histórico de revisões ({history.length || card.reviewCount})
            </span>
            {history.length > 0 ? (
              <ul class="m-0 p-0 list-none space-y-0.5 text-content-primary">
                {history.slice(-6).map((entry, idx) => (
                  <li key={`${entry.date}-${idx}`}>
                    {formatCardDateBr(entry.date)}:{' '}
                    <span
                      class={entry.correct ? 'text-green font-semibold' : 'text-red font-semibold'}
                    >
                      {entry.wasGuess ? 'chute' : entry.correct ? 'acertou' : 'errou'}
                    </span>
                    {entry.pickedOption
                      ? ` (${formatOptionDisplay(card.questionType, entry.pickedOption)})`
                      : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p class="text-content-secondary m-0">
                {card.reviewCount > 0
                  ? `${card.reviewCount} ${card.reviewCount === 1 ? 'revisão registrada' : 'revisões registradas'}`
                  : 'Ainda não revisado'}
              </p>
            )}
          </div>
        </div>

        {siblings.length > 0 && (
          <div class="pt-2 border-t border-border-default space-y-1.5">
            <span class="text-xs font-semibold text-content-secondary block">
              Outros erros neste tópico ({siblings.length})
            </span>
            <div class="flex flex-wrap gap-1.5">
              {siblings.map(sibling => (
                <button
                  key={sibling.id}
                  type="button"
                  onClick={() => onSelectCard(sibling)}
                  class="text-xs px-2.5 py-1 rounded border border-border-default bg-surface-subtle text-brand-secondary hover:border-accent cursor-pointer"
                >
                  {formatCardDateBr(sibling.errorDate || sibling.createdAt)} ·{' '}
                  {sibling.errorCategory
                    ? ERROR_CATEGORY_LABELS[sibling.errorCategory] || sibling.errorCategory
                    : 'Revisar'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
