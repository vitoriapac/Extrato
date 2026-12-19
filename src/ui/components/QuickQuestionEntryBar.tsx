import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  parseCopiedPlatformStats,
  parseQuickQuestionShorthand,
} from '../../domain/questions/quick-question-parser.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';
import { InputField, TextareaField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import { lazyView } from '../lazy-view.js';
import type { BatchQuestionBuildResult } from '../../domain/questions/batch-question-entry.js';
import type { FreshVsRetryStats } from '../../domain/analytics/study-metrics.js';

// Lançamento em lote: só baixa quando aberto.
const BatchQuestionEntryModal = lazyView(() =>
  import('../modals/BatchQuestionEntryModal.js').then(module => module.BatchQuestionEntryModal)
);

/** Abre, de fora da barra, a caixa de colar (`paste`) ou o lote (`batch`). */
export const QUICK_QUESTION_OPEN_EVENT = 'quick-question-open';

export interface QuickQuestionEntryPayload {
  subjectId: string;
  topicId: string | null;
  resolved: number;
  correct: number;
  blank: number | null;
  minutes: number | null;
  banca: string | null;
  retry: boolean;
}

export interface QuickQuestionEntryBarProps {
  subjects: Array<{ id: string; name: string }>;
  topicsForSubject: (subjectId: string) => Array<{ id: string; name: string }>;
  defaultSubjectId?: string | null;
  /** Tópico da última sessão estudada: quem acabou de estudar registra sem procurar o tópico. */
  defaultTopicId?: string | null;
  /** Quem já registra questões continua no formato de uma linha; quem começa vê dois campos simples. */
  expressByDefault?: boolean;
  /** Com edital ativo, questão sem tópico não entra no acerto da prova: avisa antes de salvar. */
  topicCountsForExam?: boolean;
  defaultBanca?: string | null;
  todayDate?: string;
  scoringMode?: 'padrao' | 'certo-errado';
  freshVsRetryStats?: FreshVsRetryStats | null;
  onSaveEntry: (entry: QuickQuestionEntryPayload) => void;
  onSaveBatch?: (records: BatchQuestionBuildResult['records']) => void;
}

export function QuickQuestionEntryBar({
  subjects,
  topicsForSubject,
  defaultSubjectId = null,
  defaultTopicId = null,
  expressByDefault = true,
  topicCountsForExam = false,
  defaultBanca = null,
  todayDate = '',
  scoringMode = 'padrao',
  freshVsRetryStats = null,
  onSaveEntry,
  onSaveBatch,
}: QuickQuestionEntryBarProps): JSX.Element | null {
  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId || subjects[0]?.id || '');
  const [topicId, setTopicId] = useState<string>(defaultTopicId || '');
  const [mode, setMode] = useState<'simple' | 'express'>(expressByDefault ? 'express' : 'simple');
  const [resolvedInput, setResolvedInput] = useState<string>('');
  const [correctInput, setCorrectInput] = useState<string>('');
  const [shorthand, setShorthand] = useState<string>('');
  const [pasteOpen, setPasteOpen] = useState<boolean>(false);
  const [pasteText, setPasteText] = useState<string>('');
  const [batchOpen, setBatchOpen] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!subjects.length) return;
    if (!subjectId || !subjects.some(s => s.id === subjectId)) {
      setSubjectId(defaultSubjectId || subjects[0].id);
      setTopicId(defaultTopicId || '');
    }
  }, [subjects, defaultSubjectId]);

  // Uma sessão nova muda o tópico padrão: a barra já montada acompanha.
  useEffect(() => {
    if (!defaultTopicId) return;
    if (defaultSubjectId) setSubjectId(defaultSubjectId);
    setTopicId(defaultTopicId);
  }, [defaultSubjectId, defaultTopicId]);

  // "Colar do TEC" e "Caderno misto" ficam no menu do cabeçalho, fora deste componente.
  useEffect(() => {
    const open = (event: Event) => {
      setSubmitError(null);
      if ((event as CustomEvent).detail === 'batch') setBatchOpen(Boolean(onSaveBatch));
      else setPasteOpen(true);
    };
    document.addEventListener(QUICK_QUESTION_OPEN_EVENT, open);
    return () => document.removeEventListener(QUICK_QUESTION_OPEN_EVENT, open);
  }, [onSaveBatch]);

  useEffect(() => {
    if (pasteOpen) document.getElementById('quickQuestionPasteTextarea')?.focus();
  }, [pasteOpen]);

  if (!subjects.length) return null;

  const topics = subjectId ? topicsForSubject(subjectId) : [];
  const parsedShorthand = shorthand.trim() ? parseQuickQuestionShorthand(shorthand) : null;
  const parsedPaste = pasteText.trim() ? parseCopiedPlatformStats(pasteText) : null;

  const commitParsed = (parsed: {
    resolved: number;
    correct: number;
    blank: number | null;
    minutes: number | null;
    banca: string | null;
    retry?: boolean;
  }) => {
    if (!subjectId) {
      setSubmitError('Selecione uma disciplina antes de registrar.');
      return;
    }
    onSaveEntry({
      subjectId,
      topicId: topicId || null,
      resolved: parsed.resolved,
      correct: parsed.correct,
      blank: parsed.blank,
      minutes: parsed.minutes,
      banca: parsed.banca || defaultBanca || null,
      retry: Boolean(parsed.retry),
    });
    setShorthand('');
    setResolvedInput('');
    setCorrectInput('');
    setPasteText('');
    setPasteOpen(false);
    setSubmitError(null);
  };

  const handleSubmitSimple = () => {
    const resolved = Number(resolvedInput);
    const correct = Number(correctInput);
    if (!Number.isInteger(resolved) || resolved <= 0) {
      setSubmitError('Informe quantas questões você fez.');
      return;
    }
    if (correctInput.trim() === '' || !Number.isInteger(correct) || correct < 0) {
      setSubmitError('Informe quantas você acertou (pode ser 0).');
      return;
    }
    if (correct > resolved) {
      setSubmitError(`Os acertos (${correct}) não podem passar das questões feitas (${resolved}).`);
      return;
    }
    commitParsed({ resolved, correct, blank: null, minutes: null, banca: defaultBanca || null });
  };

  const handleSubmitShorthand = (event: Event) => {
    event.preventDefault();
    if (mode === 'simple') {
      handleSubmitSimple();
      return;
    }
    const res = parseQuickQuestionShorthand(shorthand);
    if (!res.ok) {
      setSubmitError(res.error || 'Formato não reconhecido.');
      return;
    }
    commitParsed(res);
  };

  const handleConfirmPaste = () => {
    const res = parseCopiedPlatformStats(pasteText);
    if (!res.ok) {
      setSubmitError(res.error || 'Não foi possível ler as estatísticas coladas.');
      return;
    }
    commitParsed(res);
  };

  return (
    <section
      class="p-card rounded-default border border-border-default bg-surface-card space-y-2"
      aria-label="Registro expresso de questões"
      data-testid="quick-question-entry-bar"
    >
      <form class="flex flex-wrap items-end gap-2" onSubmit={handleSubmitShorthand} novalidate>
        <SelectField
          id="quickQuestionSubject"
          label="Disciplina"
          size="compact"
          className="min-w-[160px] flex-1"
          aria-label="Disciplina do registro expresso"
          value={subjectId}
          onChange={e => {
            setSubjectId(e.currentTarget.value);
            setTopicId('');
          }}
          options={subjects.map(s => ({ value: s.id, label: s.name }))}
        />

        <SelectField
          id="quickQuestionTopic"
          label="Tópico (opcional)"
          size="compact"
          className="min-w-[180px] flex-1"
          aria-label="Tópico do registro expresso"
          value={topicId}
          onChange={e => setTopicId(e.currentTarget.value)}
          options={[
            { value: '', label: 'Sem tópico específico' },
            ...topics.map(t => ({ value: t.id, label: t.name })),
          ]}
        />

        {mode === 'simple' ? (
          <>
            <InputField
              id="quickQuestionResolvedInput"
              label="Quantas fez"
              size="compact"
              type="number"
              inputMode="numeric"
              min={1}
              className="w-[120px]"
              value={resolvedInput}
              onInput={e => {
                setResolvedInput(e.currentTarget.value);
                if (submitError) setSubmitError(null);
              }}
            />
            <InputField
              id="quickQuestionCorrectInput"
              label="Quantas acertou"
              size="compact"
              type="number"
              inputMode="numeric"
              min={0}
              className="w-[120px]"
              aria-describedby={submitError ? 'quickQuestionShorthandError' : undefined}
              aria-invalid={submitError ? 'true' : undefined}
              value={correctInput}
              onInput={e => {
                setCorrectInput(e.currentTarget.value);
                if (submitError) setSubmitError(null);
              }}
            />
          </>
        ) : (
          <div class="flex flex-col gap-1 min-w-[220px] flex-[2]">
            <InputField
              id="quickQuestionShorthandInput"
              label="Lançamento expresso (Enter para salvar)"
              size="compact"
              type="text"
              fullWidth
              placeholder={
                scoringMode === 'certo-errado'
                  ? 'Ex.: 30q 25c 2b fgv 35m ref ou 25/21 cebraspe'
                  : 'Ex.: 30q 25c fgv 35m ref ou 25/21'
              }
              aria-describedby={
                submitError
                  ? 'quickQuestionShorthandHint quickQuestionShorthandError'
                  : 'quickQuestionShorthandHint'
              }
              aria-invalid={submitError ? 'true' : undefined}
              value={shorthand}
              onInput={e => {
                setShorthand(e.currentTarget.value);
                if (submitError) setSubmitError(null);
              }}
            />
            {/* A sintaxe fica à vista: o exemplo do campo some ao digitar. */}
            <p id="quickQuestionShorthandHint" class="text-xs text-content-secondary m-0">
              q resolvidas · c acertos · {scoringMode === 'certo-errado' ? 'b em branco · ' : ''}m
              minutos; banca e "ref" (refeitas) são opcionais.
            </p>
          </div>
        )}

        <div class="flex flex-wrap items-center gap-2">
          <Button id="quickQuestionSubmitBtn" type="submit" variant="primary" size="small">
            <Icon name="bolt" size={14} class="icon-inline" />
            Registrar
          </Button>
        </div>
      </form>

      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-content-secondary">
        <button
          type="button"
          class="bg-transparent border-0 p-0 underline cursor-pointer text-content-secondary hover:text-content-primary"
          data-testid="quick-question-mode-toggle"
          onClick={() => {
            setMode(mode === 'simple' ? 'express' : 'simple');
            setSubmitError(null);
          }}
        >
          {mode === 'simple'
            ? 'Prefere digitar numa linha? Usar o formato rápido'
            : 'Usar campos separados (fez e acertou)'}
        </button>
        {topicCountsForExam && !topicId && (
          <span data-testid="quick-question-topic-hint">
            Sem tópico, estas questões não entram no seu acerto da prova.
          </span>
        )}
      </div>

      {mode === 'express' && parsedShorthand && parsedShorthand.ok && (
        <div
          class="flex flex-wrap items-center gap-2 text-xs text-content-secondary"
          role="status"
          data-testid="quick-question-preview"
        >
          <span>
            Prévia: <strong>{parsedShorthand.resolved}</strong> resolvidas ·{' '}
            <strong>{parsedShorthand.correct}</strong> acertos (
            {Math.round((parsedShorthand.correct / parsedShorthand.resolved) * 100)}%)
          </span>
          {parsedShorthand.blank != null && <span>· {parsedShorthand.blank} em branco</span>}
          {(parsedShorthand.banca || defaultBanca) && (
            <span>· Banca: {parsedShorthand.banca || defaultBanca}</span>
          )}
          {parsedShorthand.minutes != null && (
            <span class="font-mono tabular-nums">· {parsedShorthand.minutes} min</span>
          )}
          {parsedShorthand.retry && <span>· Refeitas</span>}
        </div>
      )}

      {submitError && (
        <p id="quickQuestionShorthandError" class="text-xs text-status-danger m-0" role="alert">
          {submitError}
        </p>
      )}

      {pasteOpen && (
        <div
          class="pt-2 border-t border-border-subtle space-y-2"
          data-testid="quick-question-paste-box"
        >
          <TextareaField
            id="quickQuestionPasteTextarea"
            label="Cole o resumo copiado da tela de caderno/estatísticas do TEC Concursos ou QConcursos"
            size="compact"
            fullWidth
            textareaClassName="h-20"
            placeholder={
              'Ex.:\nQuestões resolvidas: 40\nCertas: 32\nErradas: 6\nEm branco: 2\nBanca: Cebraspe\nTempo: 48 min'
            }
            aria-label="Texto colado do TEC ou QConcursos"
            value={pasteText}
            onInput={e => {
              setPasteText(e.currentTarget.value);
              if (submitError) setSubmitError(null);
            }}
          />
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs text-content-secondary">
              {parsedPaste
                ? parsedPaste.ok
                  ? `Detectado: ${parsedPaste.resolved} questões · ${parsedPaste.correct} acertos${parsedPaste.blank != null ? ` · ${parsedPaste.blank} brancas` : ''}${parsedPaste.banca ? ` · ${parsedPaste.banca}` : ''}`
                  : parsedPaste.error
                : 'Aguardando estatísticas coladas.'}
            </span>
            <div class="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="small"
                onClick={() => setPasteOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                id="quickQuestionPasteConfirmBtn"
                type="button"
                variant="secondary"
                size="small"
                disabled={!parsedPaste?.ok}
                onClick={handleConfirmPaste}
              >
                <Icon name="check" size={14} class="icon-inline" />
                Importar estatísticas
              </Button>
            </div>
          </div>
        </div>
      )}
      {freshVsRetryStats && freshVsRetryStats.totalResolved >= 10 && (
        <div
          class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle text-xs text-content-secondary"
          data-testid="fresh-vs-retry-strip"
        >
          <span>
            Últimos {freshVsRetryStats.windowDays} dias, todas as provas:{' '}
            <strong>{freshVsRetryStats.freshPercent}% inéditas</strong> (
            {freshVsRetryStats.freshResolved}) ·{' '}
            <strong>{freshVsRetryStats.retryPercent}% refeitas</strong> (
            {freshVsRetryStats.retryResolved})
          </span>
          {freshVsRetryStats.highRetryAlert && (
            <span class="text-status-warning font-medium">
              Atenção: &gt;40% de questões repetidas nos últimos {freshVsRetryStats.windowDays}{' '}
              dias.
            </span>
          )}
        </div>
      )}

      {onSaveBatch && todayDate && (
        <BatchQuestionEntryModal
          open={batchOpen}
          onClose={() => setBatchOpen(false)}
          subjects={subjects}
          topicsForSubject={topicsForSubject}
          defaultSubjectId={subjectId || defaultSubjectId}
          defaultBanca={defaultBanca}
          todayDate={todayDate}
          scoringMode={scoringMode}
          onSaveBatch={onSaveBatch}
        />
      )}
    </section>
  );
}
