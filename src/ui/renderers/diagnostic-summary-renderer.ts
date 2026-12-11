import { formatPeriodBR } from '../../core/format-date.js';
import { diagnosticSignalLabel } from '../../domain/diagnostics/diagnostic-vocabulary.js';
import { renderDisclosure } from '../components/analytical-presentation.js';
import { SHARED_SIGNALS_LIMITATION } from '../../application/diagnostics/build-consolidated-signals.js';

const metrics: Record<string, any> = {
  mastery: ['Domínio', '/100'],
  retention: ['Retenção', '/100'],
  accuracy: ['Acerto', '%'],
  target: ['Meta', '%'],
  impact: ['Impacto', '/100'],
  coverage: ['Cobertura', '/100'],
  questionCount: ['Questões', ''],
  urgency: ['Urgência da revisão', '/100'],
  presencePercent: ['Incidência', '%'],
};
const measurements = (signal: Record<string, any>) =>
  Object.entries(signal?.metrics || {}).filter(
    ([key, value]) =>
      metrics[key] &&
      (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
      Number.isFinite(Number(value))
  );
const renderMeasurements = (rows: any[], escapeHtml: (value: any) => string) =>
  rows.length
    ? `<dl class="diagnostic-evidence">${rows.map(([key, value]) => `<div><dt>${metrics[key][0]}</dt><dd>${escapeHtml(value)}${metrics[key][1]}</dd></div>`).join('')}</dl>`
    : '';

export function renderDiagnosticSummary(
  item: Record<string, any>,
  primary: Record<string, any>,
  { escapeHtml, headingHTML = '', notes = [], actionHTML = '', moreHTML = '' }: any
) {
  const label = diagnosticSignalLabel(item.primarySignal);
  const reason = primary?.reasons?.[0];
  const primaryMeasurements = measurements(primary);
  const supporting = (item.signals || [])
    .filter(
      (signal: any) =>
        signal !== primary &&
        signal.active &&
        // "Coletar evidência" repete a mesma frase em cada cartão: o cartão já mostra "Evidência: …" e a legenda explica.
        !['recommendation-available', 'collect-evidence'].includes(signal.kind)
    )
    .filter(
      (signal: any, index: any, rows: any) =>
        rows.findIndex((other: any) => other.kind === signal.kind) === index
    );
  const renderSupporting = (rows: any[]) =>
    `<ul>${rows.map((signal: any) => `<li><strong>${escapeHtml(diagnosticSignalLabel(signal.kind))}</strong>${signal.reasons?.[0] ? ` · ${escapeHtml(signal.reasons[0])}` : ''}${renderMeasurements(measurements(signal), escapeHtml)}</li>`).join('')}</ul>`;
  const period =
    primary?.period?.start && primary?.period?.end
      ? formatPeriodBR(primary.period.start, primary.period.end)
      : null;
  // O aviso comum fica uma vez no topo da lista; o card só traz o que é dele.
  const ownLimitation =
    item.limitation && item.limitation !== SHARED_SIGNALS_LIMITATION ? item.limitation : null;
  const method =
    ownLimitation || period
      ? `<details class="diagnostic-detail__method"><summary>Ver metodologia</summary><template data-lazy>${ownLimitation ? `<p>${escapeHtml(ownLimitation)}</p>` : ''}${period ? `<p>Período observado: ${escapeHtml(period)}.</p>` : ''}</template></details>`
      : '';
  // Sem medidas, sem sinais de apoio e sem metodologia, não há o que abrir: a dobra vazia sai.
  const hasDetail = primaryMeasurements.length > 0 || supporting.length > 0 || Boolean(method);
  // "Lacuna · Lacuna de 64/100" diz a palavra duas vezes: o rótulo só entra quando o motivo não começa por ele.
  const lead = reason?.startsWith(label)
    ? ''
    : `<strong>${escapeHtml(label)}</strong>${reason ? ' · ' : ''}`;
  return `<div class="diagnostic-reading">${headingHTML}<p class="diagnostic-primary-reason">${lead}${escapeHtml(reason || '')}</p>
    <p class="diagnostic-quality">${['Evidência: ' + escapeHtml(item.evidence?.label || 'Não avaliada'), ...notes].join(' · ')}</p></div>
    ${actionHTML}
    ${
      !hasDetail && !moreHTML
        ? ''
        : renderDisclosure({
            title: 'Detalhes',
            summaryLabel: `Detalhes: ${item.name || 'conteúdo sem nome'}`,
            className: 'diagnostic-detail',
            bodyClassName: 'diagnostic-detail__body',
            contentHTML: `
      ${primaryMeasurements.length ? renderMeasurements(primaryMeasurements, escapeHtml) : '<p class="analytics-note">Ainda não há medidas detalhadas para o sinal principal.</p>'}
      ${supporting.length ? `<div class="diagnostic-supporting"><strong>Também observado</strong>${renderSupporting(supporting)}</div>` : ''}
      ${method}
      ${moreHTML}
    `,
          })
    }`;
}
