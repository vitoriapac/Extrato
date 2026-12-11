import { useMemo, useState } from 'preact/hooks';
import {
  type DiagnosticScoreValue,
  type PlanDiagnosticAnswers,
  evaluateStudyPlanDiagnostic,
} from '../../domain/tools/free-tools-calc.js';

interface DiagnosticQuestion {
  id: keyof PlanDiagnosticAnswers;
  title: string;
  options: { value: DiagnosticScoreValue; label: string }[];
}

const QUESTIONS: DiagnosticQuestion[] = [
  {
    id: 'weeklyHoursRealism',
    title: '1. Sua carga horária semanal planejada cabe na sua semana real de trabalho/casa?',
    options: [
      { value: 0, label: 'Frequentemente atraso e acumulo metas' },
      { value: 1, label: 'Cumpro na maioria dos dias, mas sufoco no fim' },
      { value: 2, label: 'Sim, fecho perto de 85%–100% quase toda semana' },
    ],
  },
  {
    id: 'weightAllocation',
    title: '2. Como você divide o tempo entre as matérias?',
    options: [
      { value: 0, label: 'Estudo o mesmo tempo para tudo ou no improviso' },
      { value: 1, label: 'Dou atenção às maiores, mas sem cálculo objetivo' },
      { value: 2, label: 'Pelo peso da prova combinado ao meu % de acerto' },
    ],
  },
  {
    id: 'spacedReview',
    title: '3. Como você programa suas revisões de conteúdos já estudados?',
    options: [
      { value: 0, label: 'Reviso só quando lembro ou antes do simulado' },
      { value: 1, label: 'Uso intervalos fixos (24h/7d/30d), mas às vezes acumula' },
      { value: 2, label: 'Revisões espaçadas ajustadas pelo desempenho em questões' },
    ],
  },
  {
    id: 'errorNotebook',
    title: '4. O que você faz quando erra questões em bateria ou simulado?',
    options: [
      { value: 0, label: 'Leio o comentário e passo para a próxima questão' },
      { value: 1, label: 'Anoto no caderno/arquivo, mas quase não releio' },
      { value: 2, label: 'Transformo a regra em registro curto com reteste periódico' },
    ],
  },
  {
    id: 'syllabusTracking',
    title: '5. Como você decide que um tópico do edital está dominado?',
    options: [
      { value: 0, label: 'Quando termino de ler o PDF ou assistir à aula' },
      { value: 1, label: 'Quando faço algumas questões logo após a aula' },
      { value: 2, label: 'Quando bato meta de questões da banca com acerto consistente' },
    ],
  },
  {
    id: 'restConsistency',
    title: '6. O que acontece quando um imprevisto impede você de estudar 1 ou 2 dias?',
    options: [
      { value: 0, label: 'Perco o ritmo da semana inteira e fico desanimado' },
      { value: 1, label: 'Tento compensar em dobro no dia seguinte' },
      { value: 2, label: 'Sigo o próximo bloco do ciclo usando minha margem de respiro' },
    ],
  },
];

export function PlanDiagnosticTool() {
  const [answers, setAnswers] = useState<PlanDiagnosticAnswers>({
    weeklyHoursRealism: 1,
    weightAllocation: 0,
    spacedReview: 1,
    errorNotebook: 0,
    syllabusTracking: 1,
    restConsistency: 1,
  });

  const result = useMemo(() => evaluateStudyPlanDiagnostic(answers), [answers]);

  function setAnswer(key: keyof PlanDiagnosticAnswers, value: DiagnosticScoreValue) {
    setAnswers(prev => ({ ...prev, [key]: value }));
  }

  return (
    <section class="tool-panel" aria-label="Diagnóstico rápido do plano de estudos">
      <div class="tool-diagnostic-form">
        {QUESTIONS.map(question => (
          <fieldset class="tool-fieldset" key={question.id}>
            <legend>{question.title}</legend>
            <div class="tool-radio-grid">
              {question.options.map(option => {
                const inputId = `diag-${question.id}-${option.value}`;
                const checked = answers[question.id] === option.value;
                return (
                  <label class="tool-radio-option" for={inputId} key={inputId}>
                    <input
                      id={inputId}
                      type="radio"
                      name={question.id}
                      checked={checked}
                      onChange={() => setAnswer(question.id, option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      <div class="tool-results" aria-live="polite">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Índice operacional do plano</span>
            <strong class="tool-kpi-value" data-testid="diagnostic-score">
              {result.score} / 100
            </strong>
            <span class="note">{result.bandLabel}</span>
          </div>
          <div class="tool-kpi tool-kpi--wide">
            <span class="tool-kpi-label">Leitura geral</span>
            <p class="note">{result.summary}</p>
          </div>
        </div>

        {result.bottlenecks.length > 0 ? (
          <div class="tool-bottlenecks">
            <h3>Seus principais pontos de ajuste agora</h3>
            <ol class="guide-list">
              {result.bottlenecks.map(item => (
                <li key={item.id}>
                  <strong>{item.title}:</strong> {item.impact} <em>O que ajustar:</em> {item.action}{' '}
                  <span class="tag">({item.appFeature})</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p class="note">Nenhum gargalo crítico detectado nas 6 frentes avaliadas.</p>
        )}
      </div>
    </section>
  );
}
