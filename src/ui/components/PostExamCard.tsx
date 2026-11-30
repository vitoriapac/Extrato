import { useState } from 'preact/hooks';
import type { PostExamModel } from '../../domain/planning/post-exam.js';
import type {
  ArchivePostExamCycleResult,
  HistoricalExamMetadataInput,
  PostExamTransitionMode,
} from '../../application/exams/archive-post-exam-cycle.js';
import { Icon } from '../primitives/icon.js';

export interface PostExamArchivePayload {
  transitionMode: PostExamTransitionMode;
  nextExamDate: string | null;
  registerHistoricalExam: boolean;
  historicalExamMetadata: HistoricalExamMetadataInput;
}

export interface PostExamCardProps {
  model: PostExamModel;
  onSaveAnswers: (answers: { total: string; correct: string; wrong: string }) => void;
  onSaveAppeal: (deadline: string) => void;
  onScheduleAppeal: () => void;
  appealScheduled: boolean;
  defaultHistoricalMeta?: Partial<HistoricalExamMetadataInput>;
  onArchiveCycle?: (
    payload: PostExamArchivePayload
  ) => Promise<ArchivePostExamCycleResult> | ArchivePostExamCycleResult;
}

const dec = (value: number) => String(value).replace('.', ',');
// "do corte" e "da meta": o rótulo já vem com o artigo contraído.
const gapText = (gap: number, label: 'do corte' | 'da meta', reference: number) =>
  gap === 0
    ? `${label === 'do corte' ? 'no corte' : 'na meta'} de ${dec(reference)}%`
    : `${dec(Math.abs(gap))} p.p. ${gap > 0 ? 'acima' : 'abaixo'} ${label} de ${dec(reference)}%`;

/** Depois da prova: gabarito preliminar, prazo de recurso e o caminho para o próximo concurso. */
export function PostExamCard({
  model,
  onSaveAnswers,
  onSaveAppeal,
  onScheduleAppeal,
  appealScheduled,
  defaultHistoricalMeta,
  onArchiveCycle,
}: PostExamCardProps) {
  const { record } = model;
  const [total, setTotal] = useState(record.total != null ? String(record.total) : '');
  const [correct, setCorrect] = useState(record.correct != null ? String(record.correct) : '');
  const [wrong, setWrong] = useState(record.wrong != null ? String(record.wrong) : '');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [transitionMode, setTransitionMode] = useState<PostExamTransitionMode>('nextExam');
  const [nextExamDate, setNextExamDate] = useState('');
  const [registerHistorical, setRegisterHistorical] = useState(true);
  const [institution, setInstitution] = useState(defaultHistoricalMeta?.institution || '');
  const [examName, setExamName] = useState(defaultHistoricalMeta?.examName || '');
  const [role, setRole] = useState(defaultHistoricalMeta?.role || '');
  const [board, setBoard] = useState(defaultHistoricalMeta?.board || '');
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);
  const input = (setter: (value: string) => void) => (event: Event) =>
    setter((event.target as HTMLInputElement).value);

  return (
    <section class="exam-protocol post-exam mb-4" aria-labelledby="postExamTitle">
      <header class="exam-protocol__head">
        <Icon name="certificate" size={16} class="shrink-0" />
        <h3 id="postExamTitle" class="m-0">
          Depois da prova
        </h3>
        <span class="exam-protocol__count">
          há {model.daysSince} {model.daysSince === 1 ? 'dia' : 'dias'}
        </span>
      </header>

      <h4 class="post-exam__subtitle">Gabarito preliminar</h4>
      <form
        class="post-exam__form"
        onSubmit={event => {
          event.preventDefault();
          onSaveAnswers({ total, correct, wrong });
        }}
      >
        <label>
          Questões
          <input
            type="number"
            min="1"
            inputMode="numeric"
            value={total}
            onInput={input(setTotal)}
          />
        </label>
        <label>
          Acertos
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={correct}
            onInput={input(setCorrect)}
          />
        </label>
        {model.net && (
          <label>
            Erros
            <input
              type="number"
              min="0"
              inputMode="numeric"
              value={wrong}
              onInput={input(setWrong)}
            />
          </label>
        )}
        <button type="submit" class="btn small">
          Calcular nota
        </button>
      </form>
      {model.estimate !== null && (
        <p class="post-exam__result" aria-live="polite">
          {model.net ? 'Nota líquida estimada' : 'Nota estimada'}:{' '}
          <strong>{dec(model.estimate)}%</strong>
          {model.cutoffGap !== null && ` · ${gapText(model.cutoffGap, 'do corte', model.cutoff!)}`}
          {model.targetGap !== null && ` · ${gapText(model.targetGap, 'da meta', model.target!)}`}.
          Pelo gabarito preliminar e sem pesos por disciplina: o resultado oficial pode mudar.
        </p>
      )}
      {model.projectionComparison && (
        <p class="post-exam__result text-xs text-content-secondary" aria-live="polite">
          {model.projectionComparison.status === 'inside'
            ? `Calibração: dentro da última faixa projetada (${dec(model.projectionComparison.range.low)}%–${dec(model.projectionComparison.range.high)}%).`
            : `Calibração: ${dec(model.projectionComparison.deltaPp)} p.p. ${model.projectionComparison.status === 'above' ? 'acima' : 'abaixo'} da última faixa projetada (${dec(model.projectionComparison.range.low)}%–${dec(model.projectionComparison.range.high)}%).`}
        </p>
      )}

      <h4 class="post-exam__subtitle">Recurso</h4>
      <div class="post-exam__form">
        <label>
          Prazo final
          <input
            type="date"
            value={record.appealDeadline || ''}
            onChange={event => onSaveAppeal((event.target as HTMLInputElement).value)}
          />
        </label>
        {record.appealDeadline && model.appealDaysLeft !== null && (
          <>
            <span class="post-exam__deadline">
              {model.appealDaysLeft === 0
                ? 'O prazo termina hoje.'
                : `Faltam ${model.appealDaysLeft} ${model.appealDaysLeft === 1 ? 'dia' : 'dias'}.`}
            </span>
            <button
              type="button"
              class="btn ghost small"
              disabled={appealScheduled}
              onClick={onScheduleAppeal}
            >
              {appealScheduled ? 'Na Agenda' : 'Pôr na Agenda'}
            </button>
          </>
        )}
      </div>

      <h4 class="post-exam__subtitle">Próximo concurso</h4>
      <p class="exam-protocol__note">
        Disciplinas, histórico, revisões e Caderno de leis continuam. Em{' '}
        <a href="#planejamento/prova">Planejamento › Prova e metas</a>, defina a nova data ou marque
        que o edital ainda não saiu.
      </p>
      {onArchiveCycle && (
        <div class="mt-3">
          {!archiveOpen ? (
            <button
              type="button"
              class="btn small"
              onClick={() => {
                setArchiveError(null);
                setArchiveOpen(true);
              }}
            >
              <Icon name="archive" size={14} class="icon-inline" />
              Arquivar ciclo e seguir para próxima prova
            </button>
          ) : (
            <form
              class="mt-2 p-3 rounded-default border border-border-subtle bg-surface-elevated space-y-3 text-xs"
              onSubmit={async event => {
                event.preventDefault();
                if (archiving) return;
                setArchiveError(null);
                setArchiving(true);
                try {
                  const res = await onArchiveCycle({
                    transitionMode,
                    nextExamDate: transitionMode === 'nextExam' ? nextExamDate : null,
                    registerHistoricalExam: registerHistorical,
                    historicalExamMetadata: {
                      institution,
                      examName,
                      role,
                      board,
                    },
                  });
                  if (!res.ok) {
                    setArchiveError(res.error || 'Não foi possível arquivar este ciclo.');
                  } else {
                    setArchiveOpen(false);
                  }
                } finally {
                  setArchiving(false);
                }
              }}
            >
              <div class="flex flex-wrap gap-3">
                <label class="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="postExamTransitionMode"
                    checked={transitionMode === 'nextExam'}
                    onChange={() => setTransitionMode('nextExam')}
                  />
                  <span>Próxima prova com data</span>
                </label>
                <label class="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="postExamTransitionMode"
                    checked={transitionMode === 'preEdital'}
                    onChange={() => setTransitionMode('preEdital')}
                  />
                  <span>Modo pré-edital (sem data ainda)</span>
                </label>
              </div>
              {transitionMode === 'nextExam' && (
                <label class="block">
                  <span>Data da próxima prova</span>
                  <input
                    type="date"
                    class="mt-1 block"
                    value={nextExamDate}
                    onInput={input(setNextExamDate)}
                  />
                </label>
              )}
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={registerHistorical}
                  onChange={event =>
                    setRegisterHistorical((event.target as HTMLInputElement).checked)
                  }
                />
                <span>Registrar também na Inteligência de Provas (para importar o caderno depois)</span>
              </label>
              {registerHistorical && (
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label>
                    <span>Órgão / Instituição</span>
                    <input
                      type="text"
                      value={institution}
                      placeholder="Ex.: Receita Federal"
                      onInput={input(setInstitution)}
                    />
                  </label>
                  <label>
                    <span>Nome da prova</span>
                    <input
                      type="text"
                      value={examName}
                      placeholder="Ex.: Auditor-Fiscal 2026"
                      onInput={input(setExamName)}
                    />
                  </label>
                  <label>
                    <span>Cargo</span>
                    <input
                      type="text"
                      value={role}
                      placeholder="Ex.: Auditor-Fiscal"
                      onInput={input(setRole)}
                    />
                  </label>
                  <label>
                    <span>Banca</span>
                    <input
                      type="text"
                      value={board}
                      placeholder="Ex.: FGV"
                      onInput={input(setBoard)}
                    />
                  </label>
                </div>
              )}
              {archiveError && (
                <p class="text-status-danger m-0" role="alert">
                  {archiveError}
                </p>
              )}
              <div class="flex flex-wrap gap-2">
                <button type="submit" class="btn small" disabled={archiving}>
                  Confirmar arquivamento
                </button>
                <button
                  type="button"
                  class="btn ghost small"
                  onClick={() => setArchiveOpen(false)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
