import { examsInScope } from '../../domain/exam-intelligence/exam-evidence.js';

const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char: string) =>
      (
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }) as Record<
          string,
          string
        >
      )[char]
  );
const confidenceLabel = (value: number) =>
  value < 0.5 ? 'Baixa' : value < 0.75 ? 'Moderada' : 'Alta';

export function renderExamClassificationReview({
  exams = [],
  examQuestions = [],
  subjects = [],
  activeExamTags = [],
  filter = 'all',
  page = 0,
}: any = {}) {
  const scoped = examsInScope(exams, activeExamTags),
    examById = new Map(scoped.map(exam => [exam.id, exam]));
  const classified = examQuestions
    .filter((question: any) => examById.has(question.examId))
    .map((question: any) => ({ ...question, pending: false }));
  const pending = scoped.flatMap(exam =>
    (exam.unresolvedQuestions || []).map((row: any) => ({
      ...row,
      examId: exam.id,
      questionNumber: row.number,
      pending: true,
    }))
  );
  const rows = [...pending, ...classified]
    .filter(
      row =>
        filter === 'all' ||
        (filter === 'unclassified' && row.pending) ||
        (filter === 'low' && !row.pending && row.classification.confidence < 0.5) ||
        (filter === 'manual' && !row.pending && row.classification.method === 'manual') ||
        (filter === 'imported' && !row.pending && row.classification.method === 'imported')
    )
    .sort(
      (a, b) =>
        Number(b.pending) - Number(a.pending) ||
        String(examById.get(a.examId)?.examName).localeCompare(
          String(examById.get(b.examId)?.examName),
          'pt-BR'
        ) ||
        a.questionNumber - b.questionNumber
    );
  const topicOptions = subjects
    .filter((subject: any) => !subject.archived)
    .flatMap((subject: any) =>
      (subject.topics || [])
        .filter((topic: any) => !topic.archived)
        .map((topic: any) => ({ id: topic.id, label: `${subject.name} → ${topic.name}` }))
    );
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize)),
    currentPage = Math.max(0, Math.min(pageCount - 1, page));
  const cards = rows
    .slice(currentPage * pageSize, (currentPage + 1) * pageSize)
    .map(row => {
      const exam = examById.get(row.examId),
        current = topicOptions.find((topic: any) => topic.id === row.topicId);
      const selectedOptionHtml = current
        ? `<option value="${escape(current.id)}" selected>${escape(current.label)}</option>`
        : '';
      const confidence = row.pending
        ? 'Sem classificação'
        : confidenceLabel(row.classification.confidence);
      const method = row.pending
        ? 'Pendente'
        : row.classification.method === 'manual'
          ? 'Manual'
          : row.classification.method === 'imported'
            ? 'Importada'
            : row.classification.method === 'catalog'
              ? 'Catálogo'
              : 'Assistida';
      return `<article class="exam-classification-row" data-review-exam="${escape(row.examId)}" data-review-number="${row.questionNumber}"><strong>Questão ${row.questionNumber} · ${escape(exam!.institution)} ${exam!.year}</strong><span>${escape(exam!.examName)} · ${escape(exam!.board)}</span><span>Atual: ${escape(current?.label || `${row.subject || 'Sem disciplina'} → ${row.topic || 'Sem tópico'}`)} · ${escape(confidence)} · ${escape(method)}</span><label>Tópico<select data-review-topic data-exam-id="${escape(row.examId)}"><option value="">Escolha um tópico</option>${selectedOptionHtml}</select></label><label>Evidência após revisão<select data-review-confidence><option value="1"${!row.pending && row.classification.confidence >= 0.75 ? ' selected' : ''}>Alta</option><option value="0.7"${!row.pending && row.classification.confidence >= 0.5 && row.classification.confidence < 0.75 ? ' selected' : ''}>Moderada</option><option value="0.4"${!row.pending && row.classification.confidence < 0.5 ? ' selected' : ''}>Baixa</option></select></label><button class="btn small" type="button" data-review-save>Salvar classificação</button></article>`;
    })
    .join('');
  return `<div class="exam-classification-toolbar"><label>Mostrar<select id="examClassificationFilter"><option value="all"${filter === 'all' ? ' selected' : ''}>Todas</option><option value="unclassified"${filter === 'unclassified' ? ' selected' : ''}>Não classificadas</option><option value="low"${filter === 'low' ? ' selected' : ''}>Baixa evidência</option><option value="manual"${filter === 'manual' ? ' selected' : ''}>Criadas manualmente</option><option value="imported"${filter === 'imported' ? ' selected' : ''}>Importadas</option></select></label><p>${rows.length} questões · página ${currentPage + 1} de ${pageCount}</p></div><div class="exam-classification-list">${cards || '<p>Nenhuma questão corresponde ao filtro.</p>'}</div><div class="modal-actions"><button class="btn ghost small" type="button" data-review-page="${currentPage - 1}"${currentPage === 0 ? ' disabled' : ''}>Anterior</button><button class="btn ghost small" type="button" data-review-page="${currentPage + 1}"${currentPage >= pageCount - 1 ? ' disabled' : ''}>Próxima</button></div>`;
}
