import type { JSX } from 'preact';
import { Badge, Button, Dialog, Icon } from '../primitives/index.js';

export interface PdfReportPreviewSummary {
  periodLabel: string;
  readinessScore?: number | null;
  subjectsCount: number;
  sessionsCount: number;
}

export interface PdfReportPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onUnlockPro: () => void;
  summary: PdfReportPreviewSummary;
}

/**
 * Prévia em memória do Relatório Estratégico em PDF A4 para usuários do plano Gratuito.
 * Exibe métricas reais no topo e os blocos analíticos detalhados com prévia borrada.
 */
export function PdfReportPreviewModal({
  open,
  onClose,
  onUnlockPro,
  summary,
}: PdfReportPreviewModalProps): JSX.Element {
  const readinessText =
    typeof summary.readinessScore === 'number' && Number.isFinite(summary.readinessScore)
      ? `${Math.round(summary.readinessScore)}%`
      : '—';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="saas"
      maxWidth="xl"
      title="Prévia do Relatório Estratégico (PDF A4)"
      description="Veja o dossiê completo de evolução, lacunas e reta final gerado com seus dados reais."
      headerLeading={
        <span class="grid size-10 place-items-center rounded-full bg-highlight text-on-highlight shrink-0">
          <Icon name="file-text" size={20} />
        </span>
      }
      footer={
        <div class="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span class="text-xs text-content-secondary inline-flex items-center gap-1.5 min-w-0">
            <Icon name="lock" size={14} class="text-accent shrink-0" />
            <span>Exportação A4 em PDF liberada no Pro.</span>
          </span>
          <div class="flex items-center justify-end gap-2 shrink-0">
            <Button variant="ghost" onClick={onClose} className="rounded whitespace-nowrap">
              Fechar
            </Button>
            <Button
              variant="cta"
              iconLeft="crown"
              onClick={onUnlockPro}
              className="rounded px-5 whitespace-nowrap"
            >
              Desbloquear PDF no Pro
            </Button>
          </div>
        </div>
      }
    >
      <div class="flex flex-col gap-4 text-content-primary">
        {/* Folha A4 simulada */}
        <div class="rounded-default border border-border-default bg-surface-card p-5 flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-default">
            <div class="flex flex-col gap-0.5">
              <span class="text-xs font-semibold uppercase tracking-wider text-highlight-text">
                Dossiê de Desempenho
              </span>
              <h4 class="text-base font-display font-semibold m-0 text-heading">
                Extrato Estratégico ({summary.periodLabel})
              </h4>
            </div>
            <Badge variant="highlight" icon="crown" className="rounded">
              Recurso Pro
            </Badge>
          </div>

          {/* Bloco 1: Números reais desbloqueados */}
          <div class="grid grid-cols-3 gap-3">
            <div class="p-3 rounded-default border border-border-default bg-surface-subtle/60 flex flex-col gap-0.5">
              <span class="text-xs text-content-secondary">Prontidão</span>
              <strong class="text-xl font-display font-semibold text-heading">
                {readinessText}
              </strong>
            </div>
            <div class="p-3 rounded-default border border-border-default bg-surface-subtle/60 flex flex-col gap-0.5">
              <span class="text-xs text-content-secondary">Disciplinas</span>
              <strong class="text-xl font-display font-semibold text-heading">
                {summary.subjectsCount}
              </strong>
            </div>
            <div class="p-3 rounded-default border border-border-default bg-surface-subtle/60 flex flex-col gap-0.5">
              <span class="text-xs text-content-secondary">Sessões</span>
              <strong class="text-xl font-display font-semibold text-heading">
                {summary.sessionsCount}
              </strong>
            </div>
          </div>

          {/* Bloco 2: Prévia borrada do diagnóstico de lacunas e projeção */}
          <div class="relative rounded-default border border-border-default bg-surface-subtle/40 p-4 overflow-hidden">
            <div
              class="flex flex-col gap-3 blur-[3px] select-none pointer-events-none"
              aria-hidden="true"
            >
              <div class="flex items-center justify-between text-xs font-semibold text-heading">
                <span>Diagnóstico de Lacunas por Banca &amp; Peso</span>
                <span>Aderência vs. Meta</span>
              </div>
              <div class="h-3 rounded-[2px] bg-surface-card border border-border-default w-4/5" />
              <div class="h-3 rounded-[2px] bg-surface-card border border-border-default w-3/5" />
              <div class="grid grid-cols-2 gap-3 pt-1">
                <div class="h-14 rounded-default bg-surface-card border border-border-default" />
                <div class="h-14 rounded-default bg-surface-card border border-border-default" />
              </div>
            </div>

            <div class="mt-3 flex items-center justify-center">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-surface-card border border-highlight-strong/40 text-xs font-medium text-content-primary">
                <Icon name="sparkles" size={13} class="text-highlight-text shrink-0" />
                <span>Inclui matriz de lacunas, previsão de edital e plano da semana em A4</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
