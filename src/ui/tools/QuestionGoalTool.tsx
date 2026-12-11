import { useMemo, useState } from 'preact/hooks';
import { calculateQuestionGoalPlan } from '../../domain/tools/free-tools-calc.js';
import {
  QUESTION_GOAL_HANDOFF_PARAM,
  QUESTION_GOAL_HANDOFF_STORAGE_KEY,
  serializeQuestionGoalHandoff,
} from '../../domain/tools/tool-handoffs.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';

const QUESTIONS_PER_TOPIC_OPTIONS = [
  { value: '20', label: '20 questões por tópico (mínimo)' },
  { value: '30', label: '30 questões por tópico (equilibrado)' },
  { value: '50', label: '50 questões por tópico (intensivo)' },
  { value: '80', label: '80 questões por tópico (pós-edital forte)' },
  { value: '100', label: '100 questões por tópico' },
];

const STUDY_DAYS_OPTIONS = [
  { value: '5', label: '5 dias na semana' },
  { value: '6', label: '6 dias na semana' },
  { value: '7', label: '7 dias na semana' },
  { value: '4', label: '4 dias na semana' },
];

export function QuestionGoalTool() {
  const [daysRemaining, setDaysRemaining] = useState(110);
  const [topicsCount, setTopicsCount] = useState(75);
  const [questionsPerTopic, setQuestionsPerTopic] = useState(30);
  const [minutesPerQuestion, setMinutesPerQuestion] = useState(3);
  const [studyDaysPerWeek, setStudyDaysPerWeek] = useState(6);

  const result = useMemo(
    () =>
      calculateQuestionGoalPlan({
        daysRemaining,
        topicsCount,
        questionsPerTopic,
        minutesPerQuestion,
        studyDaysPerWeek,
      }),
    [daysRemaining, topicsCount, questionsPerTopic, minutesPerQuestion, studyDaysPerWeek]
  );

  const paceBadge =
    result.paceStatus === 'sustentavel'
      ? { className: 'tool-badge tool-badge--good', label: 'Ritmo sustentável' }
      : result.paceStatus === 'intenso'
        ? { className: 'tool-badge tool-badge--warn', label: 'Ritmo intenso (exige foco)' }
        : {
            className: 'tool-badge tool-badge--danger',
            label: 'Volume muito alto — reduza tópicos ou prazo',
          };

  return (
    <section class="tool-panel" aria-label="Calculadora de meta de questões até a prova">
      <div class="tool-grid">
        <InputField
          id="qgoal-days"
          type="number"
          min={7}
          max={730}
          label="Dias até a prova"
          value={String(daysRemaining)}
          onInput={e => setDaysRemaining(Number((e.currentTarget as HTMLInputElement).value) || 7)}
        />
        <InputField
          id="qgoal-topics"
          type="number"
          min={5}
          max={500}
          label="Quantidade de tópicos do edital"
          value={String(topicsCount)}
          onInput={e => setTopicsCount(Number((e.currentTarget as HTMLInputElement).value) || 5)}
        />
        <SelectField
          id="qgoal-per-topic"
          label="Meta de questões por tópico"
          options={QUESTIONS_PER_TOPIC_OPTIONS}
          value={String(questionsPerTopic)}
          onChange={e =>
            setQuestionsPerTopic(Number((e.currentTarget as HTMLSelectElement).value) || 30)
          }
        />
        <InputField
          id="qgoal-minutes"
          type="number"
          min={1}
          max={15}
          step={0.5}
          label="Minutos médios por questão (com correção)"
          value={String(minutesPerQuestion)}
          onInput={e =>
            setMinutesPerQuestion(Number((e.currentTarget as HTMLInputElement).value) || 2)
          }
        />
        <SelectField
          id="qgoal-study-days"
          label="Dias de estudo por semana"
          options={STUDY_DAYS_OPTIONS}
          value={String(studyDaysPerWeek)}
          onChange={e =>
            setStudyDaysPerWeek(Number((e.currentTarget as HTMLSelectElement).value) || 6)
          }
        />
      </div>

      <div class="tool-results" aria-live="polite">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Meta por dia de estudo</span>
            <strong class="tool-kpi-value" data-testid="questions-per-day">
              {result.questionsPerStudyDay} questões/dia
            </strong>
            <span class="note">~{result.dailyQuestionMinutes} min por dia só em questões</span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Volume semanal</span>
            <strong class="tool-kpi-value">{result.questionsPerWeek} / sem</strong>
            <span class="note">
              {result.weeklyQuestionHours.toLocaleString('pt-BR')} h/semana de prática + correção
            </span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Total até a prova</span>
            <strong class="tool-kpi-value">
              {result.totalQuestions.toLocaleString('pt-BR')} questões
            </strong>
            <span class={paceBadge.className}>{paceBadge.label}</span>
          </div>
        </div>

        <div class="tool-actions">
          <button
            type="button"
            class="cta-accent"
            data-testid="qgoal-open-in-app"
            onClick={() => {
              try {
                localStorage.setItem(
                  QUESTION_GOAL_HANDOFF_STORAGE_KEY,
                  serializeQuestionGoalHandoff({
                    questionsPerWeek: result.questionsPerWeek,
                    questionsPerStudyDay: result.questionsPerStudyDay,
                    totalQuestions: result.totalQuestions,
                    daysRemaining,
                    studyDaysPerWeek,
                    paceStatus: result.paceStatus,
                  })
                );
              } catch {
                // Storage indisponível: /app exibirá aviso seguro sem alterar dados.
              }
              location.assign(`/app?${QUESTION_GOAL_HANDOFF_PARAM}=1`);
            }}
          >
            Abrir meta de questões grátis no Extrato
          </button>
          <span class="note">Abre uma prévia na aba Metas. Nada é salvo até você confirmar.</span>
        </div>
      </div>
    </section>
  );
}
