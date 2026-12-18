import { useMemo, useState } from 'preact/hooks';
import type { ErrorFlashcard } from '../../../core/types.js';
import type { CreateFlashcardInput } from '../../../domain/notebook/error-notebook-engine.js';
import {
  parseFlashcardImportPreview,
  type FlashcardImportFormat,
  type ImportSubjectOption,
} from '../../../domain/notebook/error-notebook-import.js';
import { Badge } from '../../primitives/badge.js';
import { Button } from '../../primitives/button.js';
import { Dialog } from '../../primitives/dialog.js';
import { TextareaField } from '../../primitives/input-field.js';
import { SelectField } from '../../primitives/select-field.js';

export interface ErrorFlashcardImportModalProps {
  open: boolean;
  onClose: () => void;
  subjects: ImportSubjectOption[];
  existingCards: ErrorFlashcard[];
  maxFlashcards: number;
  canImportFlashcards: boolean;
  todayDate?: string;
  onConfirmImport: (items: CreateFlashcardInput[]) => void;
  onUnlockImport?: () => void;
}

const FORMAT_OPTIONS: Array<{ value: FlashcardImportFormat; label: string }> = [
  { value: 'auto', label: 'Detectar automaticamente' },
  { value: 'anki_tsv', label: 'Anki (TSV separado por Tab)' },
  { value: 'csv', label: 'Planilha CSV (; ou ,)' },
  { value: 'markdown', label: 'Tabela Markdown (Notion)' },
];

/**
 * Modal de importação de flashcards 100% em memória (zero mutação até confirmação explícita).
 */
export function ErrorFlashcardImportModal({
  open,
  onClose,
  subjects,
  existingCards,
  maxFlashcards,
  canImportFlashcards,
  todayDate,
  onConfirmImport,
  onUnlockImport,
}: ErrorFlashcardImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [format, setFormat] = useState<FlashcardImportFormat>('auto');
  const [fallbackSubjectId, setFallbackSubjectId] = useState(subjects[0]?.id || '');
  const [fallbackTopicId, setFallbackTopicId] = useState(subjects[0]?.topics[0]?.id || '');

  const currentSubject = subjects.find(s => s.id === fallbackSubjectId) || subjects[0];
  const currentTopics = currentSubject?.topics || [];

  const preview = useMemo(
    () =>
      parseFlashcardImportPreview({
        rawText,
        format,
        subjects,
        existingCards,
        maxFlashcards,
        fallbackSubjectId: currentSubject?.id,
        fallbackTopicId:
          currentTopics.find(t => t.id === fallbackTopicId)?.id || currentTopics[0]?.id,
        todayDate,
      }),
    [
      rawText,
      format,
      subjects,
      existingCards,
      maxFlashcards,
      currentSubject?.id,
      currentTopics,
      fallbackTopicId,
      todayDate,
    ]
  );

  function handleLoadFile(file: File | null | undefined) {
    if (!file) return;
    file
      .text()
      .then(text => setRawText(text))
      .catch(() => {});
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xl"
      title="Importar flashcards (Anki, CSV ou Notion)"
      description="A prévia roda em memória sem alterar seu caderno até você confirmar."
      footer={
        <div class="flex flex-wrap justify-between items-center gap-2 w-full">
          <span class="text-xs text-content-secondary font-mono tabular-nums">
            Vagas disponíveis no plano: {preview.availableSlots}
          </span>
          <div class="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            {canImportFlashcards ? (
              <Button
                variant="primary"
                disabled={preview.importableItems.length === 0}
                onClick={() => {
                  onConfirmImport(preview.importableItems);
                  setRawText('');
                  onClose();
                }}
              >
                Confirmar importação ({preview.importableItems.length})
              </Button>
            ) : (
              <Button variant="primary" iconLeft="lock" onClick={() => onUnlockImport?.()}>
                Desbloquear importação no Pro
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div class="space-y-4 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SelectField
            id="errImportFormat"
            label="Formato:"
            fullWidth
            value={format}
            onChange={e =>
              setFormat((e.target as HTMLSelectElement).value as FlashcardImportFormat)
            }
            options={FORMAT_OPTIONS}
          />
          <SelectField
            id="errImportFallbackSubject"
            label="Disciplina padrão (se ausente):"
            fullWidth
            value={currentSubject?.id || ''}
            onChange={e => {
              const nextSubjId = (e.target as HTMLSelectElement).value;
              setFallbackSubjectId(nextSubjId);
              const nextSubj = subjects.find(s => s.id === nextSubjId);
              setFallbackTopicId(nextSubj?.topics[0]?.id || '');
            }}
            options={subjects.map(s => ({ value: s.id, label: s.name }))}
          />
          <SelectField
            id="errImportFallbackTopic"
            label="Tópico padrão (se ausente):"
            fullWidth
            value={
              currentTopics.find(t => t.id === fallbackTopicId)?.id || currentTopics[0]?.id || ''
            }
            onChange={e => setFallbackTopicId((e.target as HTMLSelectElement).value)}
            options={
              currentTopics.length === 0
                ? [{ value: 'general', label: 'Geral' }]
                : currentTopics.map(t => ({ value: t.id, label: t.name }))
            }
          />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-surface-subtle p-2.5">
          <span class="text-content-secondary">
            Carregue um arquivo <code>.tsv</code>, <code>.csv</code> ou <code>.md</code> ou cole os
            dados abaixo.
          </span>
          <label class="btn btn-secondary btn-small cursor-pointer" for="errImportFileInput">
            Escolher arquivo
          </label>
          <input
            id="errImportFileInput"
            type="file"
            accept=".tsv,.txt,.csv,.md,text/plain,text/csv,text/tab-separated-values"
            class="sr-only"
            onChange={e => handleLoadFile((e.target as HTMLInputElement).files?.[0])}
          />
        </div>

        <TextareaField
          id="errImportRawText"
          label="Conteúdo para importar:"
          fullWidth
          textareaClassName="h-32 font-mono text-xs"
          placeholder="Ex. Anki TSV: O prazo é {{c1::15 dias}}<TAB>Art. 1.003 CPC<TAB>cpc prazo"
          value={rawText}
          onInput={e => setRawText((e.target as HTMLTextAreaElement).value)}
        />

        {rawText.trim().length > 0 && (
          <div class="space-y-3 rounded-default border border-border-default bg-surface-subtle p-3">
            <div class="flex flex-wrap items-center gap-2">
              <Badge variant="info">Formato: {preview.detectedFormat}</Badge>
              <Badge variant="success">Prontos: {preview.importableItems.length}</Badge>
              {preview.duplicateCount > 0 && (
                <Badge variant="warning">Duplicados ignorados: {preview.duplicateCount}</Badge>
              )}
              {preview.overflowCount > 0 && (
                <Badge variant="danger">Fora do limite do plano: {preview.overflowCount}</Badge>
              )}
              {preview.invalidCount > 0 && (
                <Badge variant="danger">Inválidos: {preview.invalidCount}</Badge>
              )}
            </div>

            {preview.previewRows.length > 0 && (
              <div class="space-y-1.5">
                <span class="font-semibold text-content-primary block">
                  Amostra dos primeiros {preview.previewRows.length} cartões:
                </span>
                <ul class="m-0 p-0 list-none space-y-1.5">
                  {preview.previewRows.map(row => (
                    <li
                      key={row.rowNumber}
                      class="p-2 rounded border border-border-subtle bg-surface-card space-y-0.5"
                    >
                      <div class="flex flex-wrap justify-between gap-2 text-content-secondary">
                        <strong>
                          {row.subjectName} · {row.topicName}
                        </strong>
                        {row.input.questionType === 'cloze' && <Badge variant="info">Cloze</Badge>}
                      </div>
                      <p class="m-0 text-content-primary truncate">{row.input.statementSummary}</p>
                      <p class="m-0 text-green truncate">{row.input.correctConcept}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
