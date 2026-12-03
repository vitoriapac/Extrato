import { useState } from 'preact/hooks';
import {
  buildWeeklyShareCaption,
  type WeeklyShareCardData,
} from '../../domain/analytics/weekly-share-card.js';
import { Badge, Button, Dialog, Icon } from '../primitives/index.js';

export interface WeeklyShareCardModalProps {
  open: boolean;
  onClose: () => void;
  data: WeeklyShareCardData;
}

function readThemeColor(cssVar: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
  return value || fallback;
}

function renderShareCardPngDataUrl(data: WeeklyShareCardData): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bgColor = readThemeColor('--bg-surface', 'rgb(15, 23, 42)');
  const cardColor = readThemeColor('--bg-card', 'rgb(30, 41, 59)');
  const borderColor = readThemeColor('--border-default', 'rgb(51, 65, 85)');
  const textColor = readThemeColor('--text-primary', 'rgb(248, 250, 252)');
  const secondaryColor = readThemeColor('--text-secondary', 'rgb(148, 163, 184)');
  const accentColor = readThemeColor('--accent', 'rgb(59, 130, 246)');

  // Fundo principal
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Cartão central
  ctx.fillStyle = cardColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, 48, 1104, 534, 24);
  ctx.fill();
  ctx.stroke();

  // Faixa superior de destaque
  ctx.fillStyle = accentColor;
  ctx.fillRect(48, 48, 1104, 10);

  // Cabeçalho
  ctx.fillStyle = accentColor;
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('EXTRATO DE ESTUDOS', 96, 120);

  ctx.fillStyle = secondaryColor;
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Semana: ${data.periodLabel}`, 96, 154);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.displayName, 96, 218);

  // Blocos de métricas (3 colunas)
  const metrics = [
    {
      label: 'HORAS LÍQUIDAS',
      value: data.formattedHours,
      sub: `${data.activeDaysCount} dia(s) ativo(s)`,
    },
    {
      label: 'SEQUÊNCIA ATUAL',
      value: `${data.streakDays} dia(s)`,
      sub: `${data.sessionsCount} sessão(ões) na semana`,
    },
    {
      label: 'TAXA DE ACERTO',
      value: data.accuracyPercent !== null ? `${data.accuracyPercent}%` : '—',
      sub:
        data.questionsTotal > 0
          ? `${data.questionsCorrect}/${data.questionsTotal} questões`
          : 'Sem questões registradas',
    },
  ];

  const boxWidth = 316;
  const boxGap = 30;
  const startX = 96;
  const boxY = 276;
  const boxHeight = 196;

  metrics.forEach((metric, index) => {
    const x = startX + index * (boxWidth + boxGap);
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, boxY, boxWidth, boxHeight, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = secondaryColor;
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(metric.label, x + 24, boxY + 48);

    ctx.fillStyle = textColor;
    ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
    ctx.fillText(metric.value, x + 24, boxY + 114);

    ctx.fillStyle = secondaryColor;
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText(metric.sub, x + 24, boxY + 158);
  });

  // Rodapé
  ctx.fillStyle = secondaryColor;
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText('extratodeestudos.com.br', 96, 536);

  return canvas.toDataURL('image/png');
}

export function WeeklyShareCardModal({ open, onClose, data }: WeeklyShareCardModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const handleDownloadPng = () => {
    const dataUrl = renderShareCardPngDataUrl(data);
    if (!dataUrl || typeof document === 'undefined') {
      setDownloadStatus('Não foi possível gerar a imagem neste navegador.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `extrato-semana-${data.periodEnd}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadStatus('Imagem PNG baixada com sucesso.');
  };

  const handleCopyCaption = async () => {
    const caption = buildWeeklyShareCaption(data);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Extrato da Semana"
    >
      <div class="flex flex-col gap-4 text-text">
        <p class="text-xs text-secondary m-0">
          Gere um cartão visual com seus números reais dos últimos 7 dias.
        </p>

        {/* Prévia visual fiel ao cartão PNG */}
        <div class="p-5 rounded-default border border-border-default bg-surface-card flex flex-col gap-4 border-t-4 border-t-accent">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-col gap-0.5">
              <span class="text-xs font-bold uppercase tracking-wider text-accent">
                Extrato de Estudos
              </span>
              <h3 class="text-lg font-bold m-0 text-text">{data.displayName}</h3>
            </div>
            <Badge variant="default" icon="clock">
              {data.periodLabel}
            </Badge>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="p-3 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-1">
              <span class="text-xs font-semibold uppercase tracking-wide text-secondary flex items-center gap-1.5">
                <Icon name="clock" size={14} class="text-accent" />
                Horas líquidas
              </span>
              <strong class="text-2xl font-bold font-data text-text">{data.formattedHours}</strong>
              <span class="text-xs text-secondary">{data.activeDaysCount} dia(s) ativo(s)</span>
            </div>

            <div class="p-3 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-1">
              <span class="text-xs font-semibold uppercase tracking-wide text-secondary flex items-center gap-1.5">
                <Icon name="flame" size={14} class="text-accent" />
                Sequência atual
              </span>
              <strong class="text-2xl font-bold font-data text-text">{data.streakDays} dia(s)</strong>
              <span class="text-xs text-secondary">{data.sessionsCount} sessão(ões) na semana</span>
            </div>

            <div class="p-3 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-1">
              <span class="text-xs font-semibold uppercase tracking-wide text-secondary flex items-center gap-1.5">
                <Icon name="circle-check" size={14} class="text-accent" />
                Taxa de acerto
              </span>
              <strong class="text-2xl font-bold font-data text-text">
                {data.accuracyPercent !== null ? `${data.accuracyPercent}%` : '—'}
              </strong>
              <span class="text-xs text-secondary">
                {data.questionsTotal > 0
                  ? `${data.questionsCorrect}/${data.questionsTotal} questões`
                  : 'Sem questões na semana'}
              </span>
            </div>
          </div>

          <div class="flex items-center justify-between text-xs text-secondary pt-1 border-t border-border-default">
            <span>extratodeestudos.com.br</span>
            <span>Resumo dos últimos 7 dias</span>
          </div>
        </div>

        {downloadStatus && (
          <div class="p-2.5 rounded-default border border-emerald-border bg-emerald-bg text-emerald text-xs font-medium">
            {downloadStatus}
          </div>
        )}

        <div class="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="secondary"
            iconLeft={copied ? 'check' : 'copy'}
            onClick={handleCopyCaption}
          >
            {copied ? 'Legenda copiada' : 'Copiar legenda'}
          </Button>
          <Button variant="primary" iconLeft="download" onClick={handleDownloadPng}>
            Baixar cartão PNG
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
