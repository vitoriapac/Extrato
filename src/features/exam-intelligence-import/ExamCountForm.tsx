import type { JSX } from 'preact';
import { useState } from 'preact/hooks';

export interface ExamCountTopic {
  id: string;
  name: string;
  archived?: boolean;
}

export interface ExamCountSubject {
  id: string;
  name: string;
  archived?: boolean;
  topics?: ExamCountTopic[];
}

export interface ExamCountSubmitPayload {
  institution: string;
  role: string;
  board: string;
  year: string;
  totalQuestions: string;
  counts: { subjectId: string; topicId: string; count: string }[];
}

export interface ExamCountSuccess {
  replaced: boolean;
  message: string;
}

interface ExamCountFormProps {
  subjects: ExamCountSubject[];
  initialBoard: string;
  onSubmit: (payload: ExamCountSubmitPayload) => ExamCountSuccess | null;
  onCancel: () => void;
}

export function ExamCountForm({
  subjects,
  initialBoard,
  onSubmit,
  onCancel,
}: ExamCountFormProps): JSX.Element {
  const [institution, setInstitution] = useState('');
  const [role, setRole] = useState('');
  const [board, setBoard] = useState(initialBoard);
  const [year, setYear] = useState('');
  const [totalQuestions, setTotalQuestions] = useState('');
  const [topicCounts, setTopicCounts] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<ExamCountSuccess | null>(null);

  if (!subjects.length) {
    return (
      <p class="analytics-note">
        Cadastre as disciplinas e os tópicos do edital antes de contar uma prova.
      </p>
    );
  }

  if (success) {
    return (
      <div class="context-note context-note--success" role="status">
        <strong>{success.replaced ? 'Contagem substituída' : 'Prova registrada'}</strong>
        <p>{success.message}</p>
      </div>
    );
  }

  const totalCounted = Object.values(topicCounts).reduce(
    (sum, raw) => sum + (Math.floor(Number(raw)) || 0),
    0
  );

  const handleSubmit = (event: Event) => {
    event.preventDefault();
    const counts = subjects.flatMap(subject =>
      (subject.topics || [])
        .filter(topic => !topic.archived)
        .map(topic => ({
          subjectId: subject.id,
          topicId: topic.id,
          count: topicCounts[`${subject.id}|${topic.id}`] ?? '',
        }))
    );
    const result = onSubmit({ institution, role, board, year, totalQuestions, counts });
    if (result) setSuccess(result);
  };

  return (
    <form class="exam-count" novalidate onSubmit={handleSubmit}>
      <div class="exam-count-meta">
        <label>
          Instituição
          <input
            id="examCountInstitution"
            required
            maxLength={300}
            placeholder="Ex.: Banco do Brasil"
            value={institution}
            onInput={e => setInstitution((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label>
          Cargo
          <input
            id="examCountRole"
            required
            maxLength={300}
            placeholder="Ex.: Escriturário"
            value={role}
            onInput={e => setRole((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label>
          Banca
          <input
            id="examCountBoard"
            required
            maxLength={200}
            value={board}
            onInput={e => setBoard((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label>
          Ano
          <input
            id="examCountYear"
            type="number"
            inputMode="numeric"
            required
            min={1990}
            max={2100}
            value={year}
            onInput={e => setYear((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label>
          Total de questões da prova <small>(opcional)</small>
          <input
            id="examCountTotal"
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            value={totalQuestions}
            onInput={e => setTotalQuestions((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </div>
      <p class="analytics-note">
        Abra cada disciplina e informe quantas questões caíram em cada tópico. Tópico sem questão
        fica em branco.
      </p>
      {subjects.map(subject => (
        <details key={subject.id} class="exam-count-subject">
          <summary>{subject.name}</summary>
          <div class="exam-count-topics">
            {(subject.topics || [])
              .filter(topic => !topic.archived)
              .map(topic => {
                const key = `${subject.id}|${topic.id}`;
                return (
                  <label key={topic.id}>
                    <span>{topic.name}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={200}
                      step={1}
                      placeholder="0"
                      data-exam-count={key}
                      value={topicCounts[key] ?? ''}
                      onInput={e => {
                        const val = (e.currentTarget as HTMLInputElement).value;
                        setTopicCounts(prev => ({ ...prev, [key]: val }));
                      }}
                    />
                  </label>
                );
              })}
          </div>
        </details>
      ))}
      <p id="examCountSum" role="status">
        {totalCounted
          ? `${totalCounted} ${totalCounted === 1 ? 'questão contada' : 'questões contadas'}.`
          : 'Nenhuma questão contada.'}
      </p>
      <button class="btn" type="submit">
        Registrar prova
      </button>{' '}
      <button class="btn ghost" type="button" id="examCountCancel" onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}
