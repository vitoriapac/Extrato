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

  const pageColor = readThemeColor('--surface-page', '#F4F6F4');
  const cardColor = readThemeColor('--surface-card', '#FBFCFA');
  const subtleColor = readThemeColor('--surface-subtle', '#E6EDE6');
  const borderColor = readThemeColor('--border-default', '#D5DDD6');
  const textColor = readThemeColor('--text-primary', '#17302A');
  const secondaryColor = readThemeColor('--text-secondary', '#4F6158');
  const headerBg = readThemeColor('--footer-bg', '#1E3F35');
  const headerText = readThemeColor('--footer-text', '#F4F6F4');
  const highlightColor = readThemeColor('--secondary', '#E9953F');
  const highlightText = readThemeColor('--secondary-text', '#A8480A');

  // Fundo externo
  ctx.fillStyle = pageColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Cartão central arredondado com recorte limpo
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(48, 48, 1104, 534, 24);
  ctx.clip();

  ctx.fillStyle = cardColor;
  ctx.fillRect(48, 48, 1104, 534);

  // Cabeçalho musgo editorial + faixa superior laranja
  ctx.fillStyle = headerBg;
  ctx.fillRect(48, 48, 1104, 176);

  ctx.fillStyle = highlightColor;
  ctx.fillRect(48, 48, 1104, 8);

  // Eyebrow em laranja e nome em destaque sobre o cabeçalho musgo
  ctx.fillStyle = highlightColor;
  ctx.font = '600 18px "IBM Plex Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText('EXTRATO DE ESTUDOS', 96, 108);

  ctx.fillStyle = headerText;
  ctx.font = '600 42px Fraunces, Georgia, serif';
  ctx.fillText(data.displayName, 96, 166);

  ctx.font = '500 20px "IBM Plex Mono", Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = highlightColor;
  ctx.fillText(`Semana: ${data.periodLabel}`, 1104, 108);
  ctx.textAlign = 'left';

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
  const boxY = 264;
  const boxHeight = 204;

  metrics.forEach((metric, index) => {
    const x = startX + index * (boxWidth + boxGap);
    ctx.fillStyle = subtleColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, boxY, boxWidth, boxHeight, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = highlightText;
    ctx.font = '600 15px "IBM Plex Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(metric.label, x + 24, boxY + 46);

    ctx.fillStyle = textColor;
    ctx.font = '600 44px Fraunces, Georgia, serif';
    ctx.fillText(metric.value, x + 24, boxY + 112);

    ctx.fillStyle = secondaryColor;
    ctx.font = '400 18px "IBM Plex Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(metric.sub, x + 24, boxY + 160);
  });

  // Rodapé do cartão
  ctx.fillStyle = secondaryColor;
  ctx.font = '500 18px "IBM Plex Mono", Consolas, monospace';
  ctx.fillText('extratoestudos.com.br', 96, 536);

  ctx.textAlign = 'right';
  ctx.fillText('Cada estudo soma.', 1104, 536);
  ctx.textAlign = 'left';

  ctx.restore();

  // Contorno externo do cartão
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, 48, 1104, 534, 24);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

export function WeeklyShareCardModal({ open, onClose, data }: WeeklyShareCardModalProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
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
    setCopyError(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        setCopied(false);
        setCopyError('Não foi possível copiar a legenda automaticamente. Tente novamente.');
      }
    } catch {
      setCopied(false);
      setCopyError('Não foi possível copiar a legenda automaticamente. Tente novamente.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="saas"
      maxWidth="xl"
      title="Extrato da Semana"
      description="Gere um cartão visual com seus números reais dos últimos 7 dias."
      headerLeading={
        <span class="grid size-10 place-items-center rounded-full bg-highlight text-on-highlight shrink-0">
          <Icon name="flame" size={20} />
        </span>
      }
      footer={
        <div class="w-full flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="secondary"
            iconLeft={copied ? 'check' : 'copy'}
            onClick={() => void handleCopyCaption()}
            className="rounded-full"
          >
            {copied ? 'Legenda copiada' : 'Copiar legenda'}
          </Button>
          <Button
            variant="cta"
            iconLeft="download"
            onClick={handleDownloadPng}
            className="rounded-full px-5"
          >
            Baixar cartão PNG
          </Button>
        </div>
      }
    >
      <div class="flex flex-col gap-4 text-content-primary">
        {/* Prévia visual do cartão PNG */}
        <div class="rounded-2xl overflow-hidden border border-border-default bg-surface-card">
          <div class="bg-surface-subtle border-b border-border-default px-5 py-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-col gap-0.5">
              <span class="text-xs font-semibold uppercase tracking-wider text-highlight-text">
                Extrato de Estudos
              </span>
              <h3 class="text-lg font-display font-semibold m-0 text-heading">
                {data.displayName}
              </h3>
            </div>
            <Badge variant="highlight" icon="clock" className="rounded-full">
              {data.periodLabel}
            </Badge>
          </div>

          <div class="p-5 flex flex-col gap-4">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="p-3.5 rounded-xl border border-border-default bg-surface-subtle/70 flex flex-col gap-1">
                <span class="text-xs font-semibold uppercase tracking-wide text-highlight-text flex items-center gap-1.5">
                  <Icon name="clock" size={14} class="text-highlight-text" />
                  Horas líquidas
                </span>
                <strong class="text-2xl font-display font-semibold text-heading">
                  {data.formattedHours}
                </strong>
                <span class="text-xs text-content-secondary">
                  {data.activeDaysCount} dia(s) ativo(s)
                </span>
              </div>

              <div class="p-3.5 rounded-xl border border-border-default bg-surface-subtle/70 flex flex-col gap-1">
                <span class="text-xs font-semibold uppercase tracking-wide text-highlight-text flex items-center gap-1.5">
                  <Icon name="flame" size={14} class="text-highlight-text" />
                  Sequência atual
                </span>
                <strong class="text-2xl font-display font-semibold text-heading">
                  {data.streakDays} dia(s)
                </strong>
                <span class="text-xs text-content-secondary">
                  {data.sessionsCount} sessão(ões) na semana
                </span>
              </div>

              <div class="p-3.5 rounded-xl border border-border-default bg-surface-subtle/70 flex flex-col gap-1">
                <span class="text-xs font-semibold uppercase tracking-wide text-highlight-text flex items-center gap-1.5">
                  <Icon name="circle-check" size={14} class="text-highlight-text" />
                  Taxa de acerto
                </span>
                <strong class="text-2xl font-display font-semibold text-heading">
                  {data.accuracyPercent !== null ? `${data.accuracyPercent}%` : '—'}
                </strong>
                <span class="text-xs text-content-secondary">
                  {data.questionsTotal > 0
                    ? `${data.questionsCorrect}/${data.questionsTotal} questões`
                    : 'Sem questões na semana'}
                </span>
              </div>
            </div>

            <div class="flex items-center justify-between text-xs font-data text-content-secondary pt-2 border-t border-border-default">
              <span>extratoestudos.com.br</span>
              <span>Resumo dos últimos 7 dias</span>
            </div>
          </div>
        </div>

        {copyError && (
          <div
            role="alert"
            class="px-3.5 py-2.5 rounded-xl border border-red/35 bg-red-bg text-red text-xs font-medium"
          >
            {copyError}
          </div>
        )}

        {downloadStatus && (
          <div
            role="status"
            class="px-3.5 py-2.5 rounded-xl border border-green/35 bg-green-bg text-green text-xs font-medium"
          >
            {downloadStatus}
          </div>
        )}
      </div>
    </Dialog>
  );
}
