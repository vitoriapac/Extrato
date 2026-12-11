import type { AppAnalyticsPortalViewModel } from '../../application/analytics/build-app-analytics-portal-view-model.js';
import { Badge } from '../primitives/badge.js';
import { Card } from '../primitives/card.js';
import { Icon } from '../primitives/icon.js';
import { MetricCard } from '../primitives/metric-card.js';
import { ProgressBar } from '../primitives/progress-bar.js';

export interface AppUsageAnalyticsViewProps {
  model: AppAnalyticsPortalViewModel['usage'];
  windowDays: number;
  posthogProjectUrl?: string;
}

/**
 * Visão de analytics de uso do produto (engajamento, retenção, funil e recursos mais usados).
 */
export function AppUsageAnalyticsView({
  model,
  windowDays,
  posthogProjectUrl,
}: AppUsageAnalyticsViewProps) {
  const { kpis, features, funnel } = model;

  return (
    <div className="space-y-6">
      <section
        aria-label="Indicadores principais de uso do app"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <MetricCard
          label="Usuários ativos hoje (DAU)"
          value={kpis.dau.toLocaleString('pt-BR')}
          detail={`WAU: ${kpis.wau.toLocaleString('pt-BR')} • MAU: ${kpis.mau.toLocaleString('pt-BR')}`}
          icon="users"
        />
        <MetricCard
          label="Stickiness (DAU / MAU)"
          value={`${kpis.stickinessPct}%`}
          detail="Frequência média de retorno"
          icon="trending-up"
        />
        <MetricCard
          label={`Novos cadastros (${windowDays}d)`}
          value={kpis.totalSignupsPeriod.toLocaleString('pt-BR')}
          detail={`${kpis.totalConversionsPeriod} upgrades para Pro`}
          icon="circle-check"
        />
        <MetricCard
          label={`Conversão Free → Pro (${windowDays}d)`}
          value={`${kpis.freeToProRatePct.toFixed(1)}%`}
          detail="Baseada nos cadastros do período"
          icon="flame"
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card as="section" className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-heading">Retenção de Coorte</h2>
            <Badge variant="info">D1 / D7 / D30</Badge>
          </div>
          <div className="space-y-3">
            <ProgressBar
              label="Retenção Dia 1 (D1)"
              value={kpis.retentionD1Pct}
              showValueText
              variant="success"
            />
            <ProgressBar
              label="Retenção Dia 7 (D7)"
              value={kpis.retentionD7Pct}
              showValueText
              variant="default"
            />
            <ProgressBar
              label="Retenção Dia 30 (D30)"
              value={kpis.retentionD30Pct}
              showValueText
              variant="warning"
            />
          </div>
        </Card>

        <Card as="section" className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-heading">Funil de Aquisição e Conversão</h2>
            {posthogProjectUrl ? (
              <a
                href={posthogProjectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-heading underline underline-offset-2"
              >
                Abrir no PostHog
                <Icon name="external-link" size={14} />
              </a>
            ) : (
              <Badge variant="default">Funil do Produto</Badge>
            )}
          </div>
          <div className="space-y-3">
            {funnel.map(step => (
              <div key={step.stepKey} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-primary">{step.label}</span>
                  <span className="text-secondary font-data">
                    {step.usersCount.toLocaleString('pt-BR')} ({step.conversionFromPreviousPct}% da
                    etapa anterior)
                  </span>
                </div>
                <ProgressBar value={step.conversionFromPreviousPct} variant="default" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card as="section" className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-heading">Funcionalidades Mais Utilizadas</h2>
          <span className="text-xs text-secondary">
            Participação sobre MAU ({kpis.mau.toLocaleString('pt-BR')})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-default text-left text-xs text-secondary">
                <th className="py-2 pr-4 font-medium">Funcionalidade</th>
                <th className="py-2 px-4 font-medium text-right">Usuários</th>
                <th className="py-2 px-4 font-medium text-right">Eventos</th>
                <th className="py-2 pl-4 font-medium w-44">Adoção</th>
              </tr>
            </thead>
            <tbody>
              {features.map(item => (
                <tr
                  key={item.featureKey}
                  className="border-b border-border-default last:border-b-0"
                >
                  <td className="py-2.5 pr-4 font-medium text-primary">{item.label}</td>
                  <td className="py-2.5 px-4 text-right font-data text-secondary">
                    {item.usersCount.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 px-4 text-right font-data text-secondary">
                    {item.eventsCount.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 pl-4">
                    <ProgressBar value={item.sharePct} showValueText variant="default" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
