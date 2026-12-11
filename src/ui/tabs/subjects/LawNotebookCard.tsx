import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { Badge, type BadgeVariant } from '../../primitives/badge.js';
import { Collapsible } from '../../primitives/collapsible.js';
import { InputField } from '../../primitives/input-field.js';
import { ProgressBar } from '../../primitives/progress-bar.js';
import { SelectField } from '../../primitives/select-field.js';
import { formatDateBR } from '../../../core/format-date.js';
import {
  lawEffectiveRange,
  lawLapProgress,
  lawStatus,
  sortLawsForReview,
  type LawStatusKey,
} from '../../../domain/law-notebook.js';
import type { LawRecord } from '../../../core/types.js';

export interface LawNotebookCardProps {
  laws: LawRecord[];
  subjects: Array<{ id: string; name: string }>;
  today: string;
  onAdd: (input: {
    name: string;
    subjectId: string | null;
    totalArticles: number | null;
    startArticle?: number | null;
    endArticle?: number | null;
    hotArticles?: string | null;
  }) => void;
  onRead: (id: string, article: number) => void;
  onCompleteLap: (id: string) => void;
  onDelete: (id: string) => void;
}

const STATUS_BADGE: Record<LawStatusKey, BadgeVariant> = {
  due: 'warning',
  stalled: 'danger',
  reading: 'info',
  new: 'default',
  resting: 'success',
};

function LawRow({
  law,
  subjectName,
  today,
  onRead,
  onCompleteLap,
  onDelete,
}: {
  law: LawRecord;
  subjectName: string | null;
  today: string;
  onRead: LawNotebookCardProps['onRead'];
  onCompleteLap: LawNotebookCardProps['onCompleteLap'];
  onDelete: LawNotebookCardProps['onDelete'];
}) {
  const [article, setArticle] = useState('');
  const status = lawStatus(law, today);
  const range = lawEffectiveRange(law);
  const progress = lawLapProgress(law);
  const inputId = `lawRead-${law.id}`;
  const submit = (event: Event) => {
    event.preventDefault();
    const value = Math.floor(Number(article));
    if (!Number.isFinite(value) || value <= 0) return;
    onRead(law.id, value);
    setArticle('');
  };
  return (
    <li class="law-row">
      <div class="law-row__head">
        <div>
          <strong>{law.name}</strong>
          {subjectName && <span class="law-row__subject"> · {subjectName}</span>}
          {range.isRange && (
            <span class="law-row__subject">
              {' '}
              ·{' '}
              {range.end != null
                ? `Arts. ${range.start}–${range.end}`
                : `A partir do art. ${range.start}`}
            </span>
          )}
        </div>
        <Badge variant={STATUS_BADGE[status.key]}>{status.label}</Badge>
      </div>
      {progress.total != null && progress.total > 0 && law.currentArticle > 0 ? (
        <ProgressBar
          value={progress.done}
          max={progress.total}
          label={progress.label || `Art. ${law.currentArticle}`}
          showValueText
        />
      ) : null}
      <p class="law-row__meta">
        {[
          // Com barra, o artigo atual já aparece nela.
          law.currentArticle > 0
            ? progress.total != null
              ? null
              : `Art. ${law.currentArticle}`
            : range.end != null && range.span != null
              ? range.isRange
                ? `Recorte: ${range.span} artigos`
                : `${range.end} artigos`
              : 'Total de artigos não informado',
          law.laps > 0
            ? `${law.laps} ${law.laps === 1 ? 'volta completa' : 'voltas completas'}`
            : null,
          law.hotArticles ? `Artigos quentes: ${law.hotArticles}` : null,
          law.lastReadAt ? `última leitura ${formatDateBR(law.lastReadAt)}` : null,
          status.key === 'resting' && status.nextLapDate
            ? `próxima volta ${formatDateBR(status.nextLapDate)}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <form class="law-row__actions" onSubmit={submit}>
        <InputField
          id={inputId}
          label="Li até o art."
          inline
          size="compact"
          type="number"
          min={range.isRange ? range.start : 1}
          max={range.end ?? undefined}
          inputMode="numeric"
          placeholder="Ex: 15"
          value={article}
          onInput={event => setArticle((event.target as HTMLInputElement).value)}
        />
        <button type="submit" class="btn tonal small">
          Registrar
        </button>
        {law.currentArticle > 0 && (
          <button type="button" class="btn ghost small" onClick={() => onCompleteLap(law.id)}>
            Concluir volta
          </button>
        )}
        <button
          type="button"
          class="btn danger small ml-auto"
          aria-label={`Excluir ${law.name}`}
          onClick={() => onDelete(law.id)}
        >
          Excluir
        </button>
      </form>
    </li>
  );
}

export function LawNotebookCard({
  laws,
  subjects,
  today,
  onAdd,
  onRead,
  onCompleteLap,
  onDelete,
}: LawNotebookCardProps): JSX.Element {
  const [name, setName] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [total, setTotal] = useState('');
  const [startArt, setStartArt] = useState('');
  const [endArt, setEndArt] = useState('');
  const [hotArticles, setHotArticles] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const subjectNames = new Map(subjects.map(subject => [subject.id, subject.name]));
  const due = laws.filter(law => ['due', 'stalled'].includes(lawStatus(law, today).key)).length;
  const normalizedQuery = searchQuery
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const filteredLaws = sortLawsForReview(laws, today).filter(law => {
    if (!normalizedQuery) return true;
    const subName = law.subjectId ? subjectNames.get(law.subjectId) || '' : '';
    const haystack = `${law.name} ${subName} ${law.hotArticles || ''}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const add = (event: Event) => {
    event.preventDefault();
    if (!name.trim()) {
      setRangeError('Informe o nome da lei.');
      return;
    }
    const totalArticles = Math.floor(Number(total));
    const startArticle = Math.floor(Number(startArt));
    const endArticle = Math.floor(Number(endArt));
    if (startArticle > 0 && endArticle > 0 && startArticle > endArticle) {
      setRangeError('O artigo inicial do recorte não pode ser maior que o final.');
      return;
    }
    if (totalArticles > 0 && endArticle > totalArticles) {
      setRangeError('O artigo final do recorte não pode passar o total de artigos.');
      return;
    }
    setRangeError('');
    onAdd({
      name: name.trim(),
      subjectId: subjectId || null,
      totalArticles: totalArticles > 0 ? totalArticles : null,
      startArticle: startArticle > 0 ? startArticle : null,
      endArticle: endArticle > 0 ? endArticle : null,
      hotArticles: hotArticles.trim() || null,
    });
    setName('');
    setTotal('');
    setStartArt('');
    setEndArt('');
    setHotArticles('');
  };

  return (
    <div class="law-notebook space-y-3" data-testid="law-notebook">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-base font-medium m-0">Caderno de leis</h3>
        {due > 0 && <Badge variant="warning">{due} para ler</Badge>}
      </div>
      <p class="text-xs text-content-secondary m-0">
        Registre até onde leu cada lei ou recorte de artigos do edital. Ao fechar uma volta, a
        próxima é sugerida em 7, 15 e depois 30 dias.
        {due > 0 && ` ${due} ${due === 1 ? 'lei pede' : 'leis pedem'} leitura agora.`}
      </p>
      <Collapsible
        className="decision-fold"
        density="compact"
        keepMounted
        defaultOpen={laws.length === 0}
        icon="plus"
        title="Nova lei"
      >
        <form class="law-notebook__add mt-2" onSubmit={add}>
          <InputField
            label="Lei"
            size="compact"
            type="text"
            value={name}
            maxLength={120}
            placeholder="Ex.: CF/88 ou Lei 8.112/1990"
            required
            onInput={event => setName((event.target as HTMLInputElement).value)}
          />
          <SelectField
            label="Disciplina"
            size="compact"
            value={subjectId}
            onChange={event => setSubjectId((event.target as HTMLSelectElement).value)}
            options={[
              { value: '', label: 'Sem disciplina' },
              ...subjects.map(subject => ({ value: subject.id, label: subject.name })),
            ]}
          />
          <InputField
            label="Total de artigos"
            size="compact"
            type="number"
            min="1"
            inputMode="numeric"
            value={total}
            placeholder="Opcional"
            onInput={event => setTotal((event.target as HTMLInputElement).value)}
          />
          <div class="col-span-full pt-2 border-t border-border-subtle space-y-2">
            <div class="text-xs font-medium text-content-secondary">
              Recorte e artigos quentes (opcional)
            </div>
            <div class="law-notebook__add">
              <InputField
                label="Do art. (recorte)"
                size="compact"
                type="number"
                min="1"
                inputMode="numeric"
                value={startArt}
                placeholder="Ex.: 37"
                aria-label="Artigo inicial do recorte"
                onInput={event => setStartArt((event.target as HTMLInputElement).value)}
              />
              <InputField
                label="Até o art. (recorte)"
                size="compact"
                type="number"
                min="1"
                inputMode="numeric"
                value={endArt}
                placeholder="Ex.: 41"
                aria-label="Artigo final do recorte"
                onInput={event => setEndArt((event.target as HTMLInputElement).value)}
              />
              <InputField
                label="Artigos quentes"
                size="compact"
                type="text"
                maxLength={120}
                value={hotArticles}
                placeholder="Ex.: Arts. 37 §6º, 41"
                aria-label="Artigos quentes mais cobrados"
                onInput={event => setHotArticles((event.target as HTMLInputElement).value)}
              />
            </div>
          </div>
          <button type="submit" class="btn small">
            Adicionar lei
          </button>
        </form>
      </Collapsible>
      {rangeError && (
        <p class="text-xs text-status-danger m-0" role="alert">
          {rangeError}
        </p>
      )}
      {laws.length > 0 && (
        <div class="flex flex-wrap items-center gap-2">
          <InputField
            label="Buscar no caderno de leis"
            hideLabel
            size="compact"
            className="flex-1 min-w-[200px]"
            fullWidth
            type="search"
            value={searchQuery}
            placeholder="Buscar lei, disciplina ou artigo..."
            aria-label="Buscar no caderno de leis"
            onInput={event => setSearchQuery((event.target as HTMLInputElement).value)}
          />
          {searchQuery && (
            <button type="button" class="btn ghost small" onClick={() => setSearchQuery('')}>
              Limpar busca
            </button>
          )}
        </div>
      )}
      {laws.length === 0 ? (
        <p class="text-xs text-content-secondary m-0">Nenhuma lei no caderno ainda.</p>
      ) : filteredLaws.length === 0 ? (
        <p class="text-xs text-content-secondary m-0">Nenhuma lei encontrada para a busca.</p>
      ) : (
        <ul class="law-notebook__list">
          {filteredLaws.map(law => (
            <LawRow
              key={law.id}
              law={law}
              subjectName={law.subjectId ? subjectNames.get(law.subjectId) || null : null}
              today={today}
              onRead={onRead}
              onCompleteLap={onCompleteLap}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
