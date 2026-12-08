import { useState } from 'preact/hooks';
import {
  buildWeeklyShareCaption,
  type ShareCardFormat,
  type WeeklyShareCardData,
} from '../../domain/analytics/weekly-share-card.js';
import { buildReferralUrl } from '../../domain/billing/referral.js';
import { Badge, Button, Dialog, Icon, SegmentedControl } from '../primitives/index.js';

export interface WeeklyShareCardModalProps {
  open: boolean;
  onClose: () => void;
  data: WeeklyShareCardData;
  referralCode?: string | null;
}

function readThemeColor(cssVar: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
  return value || fallback;
}

export function renderShareCardPngDataUrl(
  data: WeeklyShareCardData,
  format: ShareCardFormat = 'landscape',
  referralUrl: string | null = null
): string | null {
  if (typeof document === 'undefined') return null;
  const isStory = format === 'story';
  const canvas = document.createElement('canvas');
  canvas.width = isStory ? 1080 : 1200;
  canvas.height = isStory ? 1920 : 630;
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

  // Fundo externo
  ctx.fillStyle = pageColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (isStory) {
    const padX = 64;
    const cardW = canvas.width - padX * 2;
    const cardY = 120;
    const cardH = canvas.height - 240;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padX, cardY, cardW, cardH, 32);
    ctx.clip();

    ctx.fillStyle = cardColor;
    ctx.fillRect(padX, cardY, cardW, cardH);

    // Cabeçalho musgo vertical + faixa superior laranja
    ctx.fillStyle = headerBg;
    ctx.fillRect(padX, cardY, cardW, 290);
    ctx.fillStyle = highlightColor;
    ctx.fillRect(padX, cardY, cardW, 12);

    ctx.fillStyle = highlightColor;
    ctx.font = '600 22px "IBM Plex Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText('EXTRATO DE ESTUDOS · SEMANA', padX + 52, cardY + 86);

    ctx.fillStyle = headerText;
    ctx.font = '600 54px Fraunces, Georgia, serif';
    ctx.fillText(data.displayName, padX + 52, cardY + 162);

    ctx.fillStyle = highlightColor;
    ctx.font = '500 24px "IBM Plex Mono", Consolas, monospace';
    ctx.fillText(`Período: ${data.periodLabel}`, padX + 52, cardY + 224);

    // 3 cards empilhados para leitura confortável em Stories
    const innerPad = 52;
    const boxW = cardW - innerPad * 2;
    const boxH = 320;
    const gap = 36;
    const startY = cardY + 356;

    metrics.forEach((metric, index) => {
      const y = startY + index * (boxH + gap);
      ctx.fillStyle = subtleColor;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(padX + innerPad, y, boxW, boxH, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = highlightText;
      ctx.font = '600 20px "IBM Plex Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(metric.label, padX + innerPad + 36, y + 66);

      ctx.fillStyle = textColor;
      ctx.font = '600 76px Fraunces, Georgia, serif';
      ctx.fillText(metric.value, padX + innerPad + 36, y + 172);

      ctx.fillStyle = secondaryColor;
      ctx.font = '400 26px "IBM Plex Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(metric.sub, padX + innerPad + 36, y + 244);
    });

    // Rodapé do Story com link de indicação quando disponível
    ctx.fillStyle = textColor;
    ctx.font = '600 28px Fraunces, Georgia, serif';
    ctx.fillText('Cada estudo soma.', padX + innerPad, cardY + cardH - 130);

    ctx.fillStyle = secondaryColor;
    ctx.font = '500 22px "IBM Plex Mono", Consolas, monospace';
    ctx.fillText(
      referralUrl ? referralUrl.replace(/^https?:\/\//, '') : 'extratoestudos.com.br',
      padX + innerPad,
      cardY + cardH - 72
    );

    ctx.restore();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(padX, cardY, cardW, cardH, 32);
    ctx.stroke();

    return canvas.toDataURL('image/png');
  }

  // Formato paisagem 1200x630 (Feed / LinkedIn / X)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(48, 48, 1104, 534, 24);
  ctx.clip();

  ctx.fillStyle = cardColor;
  ctx.fillRect(48, 48, 1104, 534);

  ctx.fillStyle = headerBg;
  ctx.fillRect(48, 48, 1104, 176);

  ctx.fillStyle = highlightColor;
  ctx.fillRect(48, 48, 1104, 8);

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

  ctx.fillStyle = secondaryColor;
  ctx.font = '500 18px "IBM Plex Mono", Consolas, monospace';
  ctx.fillText(
    referralUrl ? referralUrl.replace(/^https?:\/\//, '') : 'extratoestudos.com.br',
    96,
    536
  );

  ctx.textAlign = 'right';
  ctx.fillText('Cada estudo soma.', 1104, 536);
  ctx.textAlign = 'left';

  ctx.restore();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, 48, 1104, 534, 24);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

export function WeeklyShareCardModal({
  open,
  onClose,
  data,
  referralCode,
}: WeeklyShareCardModalProps) {
  const [format, setFormat] = useState<ShareCardFormat>('landscape');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const referralUrl = buildReferralUrl(referralCode);

  const handleDownloadPng = () => {
    const dataUrl = renderShareCardPngDataUrl(data, format, referralUrl);
    if (!dataUrl || typeof document === 'undefined') {
      setDownloadStatus('Não foi possível gerar a imagem neste navegador.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download =
      format === 'story'
        ? `extrato-semana-stories-${data.periodEnd}.png`
        : `extrato-semana-${data.periodEnd}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadStatus(
      format === 'story'
        ? 'Imagem vertical 9:16 (Stories) baixada com sucesso.'
        : 'Imagem PNG baixada com sucesso.'
    );
  };

  const handleCopyCaption = async () => {
    const caption = buildWeeklyShareCaption(data, { referralUrl });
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
            className="rounded"
          >
            {copied ? 'Legenda copiada' : 'Copiar legenda'}
          </Button>
          <Button
            variant="cta"
            iconLeft="download"
            onClick={handleDownloadPng}
            className="rounded px-5"
          >
            Baixar cartão PNG
          </Button>
        </div>
      }
    >
      <div class="flex flex-col gap-4 text-content-primary">
        {/* Seletor de formato Feed (16:9 / 1200x630) ou Stories (9:16 / 1080x1920) */}
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-medium text-content-secondary">Formato do cartão PNG</span>
          <SegmentedControl
            size="sm"
            label="Formato da imagem compartilhável"
            value={format}
            onChange={value => setFormat(value as ShareCardFormat)}
            options={[
              { value: 'landscape', label: 'Feed (1200×630)', icon: 'photo' },
              { value: 'story', label: 'Stories 9:16', icon: 'devices' },
            ]}
          />
        </div>

        {/* Prévia visual do cartão PNG */}
        <div
          class={`rounded-default overflow-hidden border border-border-default bg-surface-card transition-all ${
            format === 'story' ? 'max-w-[320px] mx-auto w-full' : 'w-full'
          }`}
        >
          <div class="bg-surface-subtle border-b border-border-default px-5 py-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-col gap-0.5">
              <span class="text-xs font-semibold uppercase tracking-wider text-highlight-text">
                Extrato de Estudos
              </span>
              <h3 class="text-lg font-display font-semibold m-0 text-heading">
                {data.displayName}
              </h3>
            </div>
            <Badge variant="highlight" icon="clock" className="rounded">
              {data.periodLabel}
            </Badge>
          </div>

          <div class="p-5 flex flex-col gap-4">
            <div
              class={`grid gap-3 ${
                format === 'story' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              <div class="p-3.5 rounded-default border border-border-default bg-surface-subtle/70 flex flex-col gap-1">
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

              <div class="p-3.5 rounded-default border border-border-default bg-surface-subtle/70 flex flex-col gap-1">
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

              <div class="p-3.5 rounded-default border border-border-default bg-surface-subtle/70 flex flex-col gap-1">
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

            <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-data text-content-secondary pt-2 border-t border-border-default">
              <span class="truncate">
                {referralUrl ? referralUrl.replace(/^https?:\/\//, '') : 'extratoestudos.com.br'}
              </span>
              <span>
                {referralUrl ? 'Indicação: +30 dias de Pro' : 'Resumo dos últimos 7 dias'}
              </span>
            </div>
          </div>
        </div>

        {copyError && (
          <div
            role="alert"
            class="px-3.5 py-2.5 rounded-default border border-red/35 bg-red-bg text-red text-xs font-medium"
          >
            {copyError}
          </div>
        )}

        {downloadStatus && (
          <div
            role="status"
            class="px-3.5 py-2.5 rounded-default border border-green/35 bg-green-bg text-green text-xs font-medium"
          >
            {downloadStatus}
          </div>
        )}
      </div>
    </Dialog>
  );
}
