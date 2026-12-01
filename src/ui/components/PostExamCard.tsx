import { useEffect, useState } from 'preact/hooks';
import { summarizeAppeals, type PostExamModel } from '../../domain/planning/post-exam.js';
import type {
  ArchivePostExamCycleResult,
  HistoricalExamMetadataInput,
  PostExamTransitionMode,
} from '../../application/exams/archive-post-exam-cycle.js';
import type {
  ExamBlueprintSubject,
  PostExamAppeal,
  PostExamBreakdownItem,
} from '../../core/types.js';
import { Icon } from '../primitives/icon.js';
import { PostExamBreakdownDialog, type BreakdownRow } from './PostExamBreakdownDialog.js';
import { PostExamAppealsDialog } from './PostExamAppealsDialog.js';

export interface PostExamArchivePayload {
  transitionMode: PostExamTransitionMode;
  nextExamDate: string | null;
  registerHistoricalExam: boolean;
  historicalExamMetadata: HistoricalExamMetadataInput;
}

export interface PostExamCardProps {
  model: PostExamModel;
  onSaveAnswers: (answers: {
    total: string;
    correct: string;
    wrong: string;
    breakdown?: [];
  }) => void;
  onSaveAppeal: (deadline: string) => void;
  onScheduleAppeal: () => void;
  appealScheduled: boolean;
  /** id → nome da disciplina, para as linhas de mínimo. */
  subjectNames?: Record<string, string>;
  /** Disciplinas do edital; vazio esconde "Detalhar por disciplina". */
  breakdownRows?: BreakdownRow[];
  blueprintSubjects?: ExamBlueprintSubject[];
  onSaveBreakdown?: (breakdown: PostExamBreakdownItem[] | []) => void;
  onSaveAppeals?: (appeals: PostExamAppeal[]) => void;
  defaultHistoricalMeta?: Partial<HistoricalExamMetadataInput>;
  onArchiveCycle?: (
    payload: PostExamArchivePayload
  ) => Promise<ArchivePostExamCycleResult> | ArchivePostExamCycleResult;
}

const dec = (value: number) => String(value).replace('.', ',');
const round1 = (value: number) => Math.round(value * 10) / 10;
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
  subjectNames = {},
  breakdownRows = [],
  blueprintSubjects = [],
  onSaveBreakdown,
  onSaveAppeals,
  defaultHistoricalMeta,
  onArchiveCycle,
}: PostExamCardProps) {
  const { record } = model;
  const [total, setTotal] = useState(record.total != null ? String(record.total) : '');
  const [correct, setCorrect] = useState(record.correct != null ? String(record.correct) : '');
  const [wrong, setWrong] = useState(record.wrong != null ? String(record.wrong) : '');
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [appealsOpen, setAppealsOpen] = useState(false);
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
  // mountPreact reaproveita a instância: o registro salvo manda sobre o que foi digitado.
  useEffect(() => {
    setTotal(record.total != null ? String(record.total) : '');
    setCorrect(record.correct != null ? String(record.correct) : '');
    setWrong(record.wrong != null ? String(record.wrong) : '');
  }, [record.total, record.correct, record.wrong]);
  const appealsSummary = summarizeAppeals(model.appeals, model.appealDaysLeft);
  const canDetail = breakdownRows.length > 0 && !!onSaveBreakdown;
  // Sem disciplinas do edital o detalhamento salvo não é editável: os totais voltam a valer.
  const detailed = !!record.breakdown?.length && canDetail;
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
          onSaveAnswers({ total, correct, wrong, breakdown: [] });
        }}
      >
        <label>
          Questões
          <input
            type="number"
            min="1"
            inputMode="numeric"
            value={detailed ? String(record.total ?? '') : total}
            readOnly={detailed}
            onInput={input(setTotal)}
          />
        </label>
        <label>
          Acertos
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={detailed ? String(record.correct ?? '') : correct}
            readOnly={detailed}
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
              value={detailed ? String(record.wrong ?? '') : wrong}
              readOnly={detailed}
              onInput={input(setWrong)}
            />
          </label>
        )}
        {detailed && canDetail ? (
          <button type="button" class="btn ghost small" onClick={() => setBreakdownOpen(true)}>
            Editar por disciplina
          </button>
        ) : (
          <button type="submit" class="btn small">
            Calcular nota
          </button>
        )}
        {!detailed && canDetail && (
          <button type="button" class="btn ghost small" onClick={() => setBreakdownOpen(true)}>
            Detalhar por disciplina
          </button>
        )}
      </form>
      {canDetail && (
        <PostExamBreakdownDialog
          open={breakdownOpen}
          rows={breakdownRows}
          net={model.net}
          blueprintSubjects={blueprintSubjects}
          initial={record.breakdown}
          onSave={onSaveBreakdown!}
          onClose={() => setBreakdownOpen(false)}
        />
      )}
      {model.estimate !== null && (
        <p class="post-exam__result" aria-live="polite">
          {model.net ? 'Nota líquida estimada' : 'Nota estimada'}:{' '}
          <strong>{dec(model.estimate)}%</strong>
          {model.cutoffGap !== null && ` · ${gapText(model.cutoffGap, 'do corte', model.cutoff!)}`}
          {model.partial &&
            ` · nota parcial · ${model.partial.filled} de ${model.partial.total} disciplinas`}
          {model.targetGap !== null && ` · ${gapText(model.targetGap, 'da meta', model.target!)}`}.{' '}
          {!detailed
            ? 'Pelo gabarito preliminar e sem pesos por disciplina: o resultado oficial pode mudar.'
            : model.weighted
              ? 'Pelo gabarito preliminar, com os pesos do edital: o resultado oficial pode mudar.'
              : 'Pelo gabarito preliminar: o resultado oficial pode mudar.'}
        </p>
      )}
      {model.net && detailed && record.breakdown?.some(row => row.wrong == null) && (
        <p class="post-exam__result text-status-danger">Informe os erros por disciplina</p>
      )}
      {model.belowMinimum.map(miss => (
        <p
          key={miss.kind === 'subject' ? miss.subjectId : `bloco-${miss.blockName}`}
          class="post-exam__result text-status-danger"
        >
          {miss.kind === 'subject'
            ? `Abaixo do mínimo em ${subjectNames[miss.subjectId] || miss.subjectId}`
            : `Abaixo do mínimo no bloco ${miss.blockName}`}{' '}
          ({dec(round1(miss.score))}% de {dec(miss.minimum)}%)
        </p>
      ))}
      {model.projectionComparison && (
        <p class="post-exam__result text-xs text-content-secondary" aria-live="polite">
          {model.projectionComparison.status === 'inside'
            ? `Calibração: dentro da última faixa projetada (${dec(model.projectionComparison.range.low)}%–${dec(model.projectionComparison.range.high)}%).`
            : `Calibração: ${dec(model.projectionComparison.deltaPp)} p.p. ${model.projectionComparison.status === 'above' ? 'acima' : 'abaixo'} da última faixa projetada (${dec(model.projectionComparison.range.low)}%–${dec(model.projectionComparison.range.high)}%).`}
        </p>
      )}

      <h4 class="post-exam__subtitle">Recurso</h4>
      <div class="post-exam__form">
        {!appealsSummary && record.appealDeadline && model.appealDaysLeft !== null && (
          <span class="post-exam__deadline">
            {model.appealDaysLeft === 0
              ? 'O prazo termina hoje.'
              : `Faltam ${model.appealDaysLeft} ${model.appealDaysLeft === 1 ? 'dia' : 'dias'}.`}
          </span>
        )}
        {appealsSummary && <span class="post-exam__deadline">{appealsSummary}</span>}
        <button type="button" class="btn ghost small" onClick={() => setAppealsOpen(true)}>
          Recursos
        </button>
      </div>
      <PostExamAppealsDialog
        open={appealsOpen}
        appeals={model.appeals}
        subjectOptions={breakdownRows}
        appealDeadline={record.appealDeadline}
        appealDaysLeft={model.appealDaysLeft}
        appealScheduled={appealScheduled}
        onSave={appeals => onSaveAppeals?.(appeals)}
        onSaveAppeal={onSaveAppeal}
        onScheduleAppeal={onScheduleAppeal}
        onClose={() => setAppealsOpen(false)}
      />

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
