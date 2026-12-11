import { useMemo, useState } from 'preact/hooks';
import { addLocalDays, formatLocalDate } from '../../core/date-utils.js';
import { calculateHoursUntilExam } from '../../domain/tools/free-tools-calc.js';
import {
  HOURS_HANDOFF_PARAM,
  HOURS_HANDOFF_STORAGE_KEY,
  serializeHoursHandoff,
} from '../../domain/tools/hours-handoff.js';
import { InputField } from '../primitives/input-field.js';

const formatNum = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function openHoursPlanInApp(params: {
  examDate: string;
  weekdayHours: number;
  weekendHours: number;
  bufferPercent: number;
  weeklyHours: number;
  netHours: number;
}) {
  try {
    localStorage.setItem(HOURS_HANDOFF_STORAGE_KEY, serializeHoursHandoff(params, Date.now()));
  } catch {
    // Sem storage (modo privado restrito): o app abre e avisa que não encontrou o rascunho.
  }
  location.assign(`/app?${HOURS_HANDOFF_PARAM}=1`);
}

export function HoursUntilExamTool() {
  const [startDate, setStartDate] = useState('2026-12-05');
  const [examDate, setExamDate] = useState('2027-04-04');
  const [weekdayHours, setWeekdayHours] = useState(2.5);
  const [weekendHours, setWeekendHours] = useState(4.5);
  const [bufferPercent, setBufferPercent] = useState(10);

  const result = useMemo(
    () =>
      calculateHoursUntilExam({
        startDate,
        examDate,
        weekdayHours,
        weekendHours,
        bufferPercent,
      }),
    [startDate, examDate, weekdayHours, weekendHours, bufferPercent]
  );

  function applyTodayStart() {
    const today = formatLocalDate(new Date());
    if (!today) return;
    setStartDate(today);
    if (examDate <= today) {
      setExamDate(addLocalDays(today, 90) || examDate);
    }
  }

  return (
    <section class="tool-panel" aria-label="Calculadora de horas líquidas até a prova">
      <div class="tool-grid">
        <InputField
          id="tool-hours-start"
          type="date"
          label="Data de início"
          value={startDate}
          onInput={e => setStartDate((e.currentTarget as HTMLInputElement).value)}
        />
        <InputField
          id="tool-hours-exam"
          type="date"
          label="Data da prova"
          value={examDate}
          onInput={e => setExamDate((e.currentTarget as HTMLInputElement).value)}
        />
        <InputField
          id="tool-hours-weekday"
          type="number"
          min={0}
          max={16}
          step={0.5}
          label="Horas líquidas por dia útil (seg–sex)"
          value={String(weekdayHours)}
          onInput={e => setWeekdayHours(Number((e.currentTarget as HTMLInputElement).value) || 0)}
        />
        <InputField
          id="tool-hours-weekend"
          type="number"
          min={0}
          max={16}
          step={0.5}
          label="Horas líquidas no fim de semana (sáb/dom)"
          value={String(weekendHours)}
          onInput={e => setWeekendHours(Number((e.currentTarget as HTMLInputElement).value) || 0)}
        />
        <InputField
          id="tool-hours-buffer"
          type="number"
          min={0}
          max={50}
          step={5}
          label="Margem para imprevistos (%)"
          hint="Reserva realista para dias cansativos, feriados ou folgas."
          value={String(bufferPercent)}
          onInput={e => setBufferPercent(Number((e.currentTarget as HTMLInputElement).value) || 0)}
        />
      </div>

      <div class="tool-actions">
        <button type="button" class="tool-btn-secondary" onClick={applyTodayStart}>
          Usar data de hoje no início
        </button>
      </div>

      <div class="tool-results" aria-live="polite">
        {result.validRange ? (
          <>
            <div class="tool-kpis">
              <div class="tool-kpi">
                <span class="tool-kpi-label">Horas líquidas totais</span>
                <strong class="tool-kpi-value" data-testid="net-hours-value">
                  {formatNum(result.netHours)} h
                </strong>
                <span class="note">{result.blocks50Min} blocos de 50 min</span>
              </div>
              <div class="tool-kpi">
                <span class="tool-kpi-label">Prazo até a véspera</span>
                <strong class="tool-kpi-value">{result.totalDays} dias</strong>
                <span class="note">
                  {result.weekdaysCount} úteis + {result.weekendDaysCount} sáb/dom
                </span>
              </div>
              <div class="tool-kpi">
                <span class="tool-kpi-label">Média semanal realista</span>
                <strong class="tool-kpi-value">{formatNum(result.weeklyAverageHours)} h/sem</strong>
                <span class="note">Bruto de {formatNum(result.grossHours)} h sem desconto</span>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Frente de estudo</th>
                    <th scope="col" class="num">
                      Proporção
                    </th>
                    <th scope="col" class="num">
                      Horas sugeridas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Teoria e avanço no edital</th>
                    <td class="num">60%</td>
                    <td class="num">{formatNum(result.theoryHours)} h</td>
                  </tr>
                  <tr>
                    <th scope="row">Questões da banca e caderno de erros</th>
                    <td class="num">25%</td>
                    <td class="num">{formatNum(result.questionsHours)} h</td>
                  </tr>
                  <tr>
                    <th scope="row">Revisões espaçadas e simulados</th>
                    <td class="num">15%</td>
                    <td class="num">{formatNum(result.reviewHours)} h</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="tool-actions">
              <button
                type="button"
                class="cta-accent"
                onClick={() =>
                  openHoursPlanInApp({
                    examDate,
                    weekdayHours,
                    weekendHours,
                    bufferPercent,
                    weeklyHours: result.weeklyAverageHours,
                    netHours: result.netHours,
                  })
                }
              >
                Abrir esse plano grátis no Extrato
              </button>
            </div>
          </>
        ) : (
          <p class="note">Informe uma data da prova posterior à data de início para calcular.</p>
        )}
      </div>
    </section>
  );
}
