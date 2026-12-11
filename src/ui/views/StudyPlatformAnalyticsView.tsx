import type { AppAnalyticsPortalViewModel } from '../../application/analytics/build-app-analytics-portal-view-model.js';
import { Badge } from '../primitives/badge.js';
import { Card } from '../primitives/card.js';
import { MetricCard } from '../primitives/metric-card.js';
import { ProgressBar } from '../primitives/progress-bar.js';

export interface StudyPlatformAnalyticsViewProps {
  model: AppAnalyticsPortalViewModel['study'];
  windowDays: number;
}

/**
 * Visão agregada de analytics de estudo da plataforma (horas, acurácia, revisões e disciplinas).
 */
export function StudyPlatformAnalyticsView({ model, windowDays }: StudyPlatformAnalyticsViewProps) {
  const { kpis, dailyTrend, topSubjects } = model;

  return (
    <div className="space-y-6">
      <section
        aria-label="Indicadores agregados de estudo"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <MetricCard
          label={`Horas estudadas (${windowDays}d)`}
          value={`${kpis.totalHours.toLocaleString('pt-BR')}h`}
          detail={`Média de ${kpis.avgHoursPerActiveStudent.toLocaleString('pt-BR')}h / aluno ativo`}
          icon="clock"
        />
        <MetricCard
          label="Acurácia global"
          value={`${kpis.globalAccuracyPct}%`}
          detail={`${kpis.totalQuestions.toLocaleString('pt-BR')} questões resolvidas`}
          icon="circle-check"
        />
        <MetricCard
          label={`Revisões concluídas (${windowDays}d)`}
          value={kpis.totalReviewsCompleted.toLocaleString('pt-BR')}
          detail="Ciclo SM-2 da plataforma"
          icon="trending-up"
        />
        <MetricCard
          label="Sequência média (Streak)"
          value={`${kpis.avgStreakDays.toLocaleString('pt-BR')} dias`}
          detail="Consistência dos estudantes ativos"
          icon="flame"
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card as="section" className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-heading">Ritmo Diário de Estudos</h2>
            <Badge variant="info">Últimos {windowDays} dias</Badge>
          </div>
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {dailyTrend.map(point => (
              <div key={point.date} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-primary">{point.dateLabel}</span>
                  <span className="text-secondary font-data">
                    {point.hours.toLocaleString('pt-BR')}h • {point.accuracyPct}% de acerto •{' '}
                    {point.activeStudents} alunos
                  </span>
                </div>
                <ProgressBar value={point.barWidthPct} variant="default" />
              </div>
            ))}
          </div>
        </Card>

        <Card as="section" className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-heading">Top Disciplinas na Plataforma</h2>
            <Badge variant="default">Consolidado</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-border-default text-left text-xs text-secondary">
                  <th className="py-2 pr-3 font-medium">Disciplina</th>
                  <th className="py-2 px-3 font-medium text-right">Horas</th>
                  <th className="py-2 px-3 font-medium text-right">Questões</th>
                  <th className="py-2 pl-3 font-medium w-32">Acurácia</th>
                </tr>
              </thead>
              <tbody>
                {topSubjects.map(subject => (
                  <tr
                    key={subject.subjectName}
                    className="border-b border-border-default last:border-b-0"
                  >
                    <td className="py-2.5 pr-3 font-medium text-primary">{subject.subjectName}</td>
                    <td className="py-2.5 px-3 text-right font-data text-secondary">
                      {subject.totalHours.toLocaleString('pt-BR')}h
                    </td>
                    <td className="py-2.5 px-3 text-right font-data text-secondary">
                      {subject.questionsCount.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 pl-3">
                      <ProgressBar
                        value={subject.accuracyPct}
                        showValueText
                        variant={subject.accuracyPct >= 75 ? 'success' : 'warning'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
