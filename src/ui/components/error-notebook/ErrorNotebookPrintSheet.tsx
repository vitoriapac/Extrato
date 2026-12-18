import type { ErrorNotebookPrintModel } from '../../../domain/notebook/error-notebook-export.js';

export interface ErrorNotebookPrintSheetProps {
  model: ErrorNotebookPrintModel;
}

/**
 * Folha A4 declarativa para impressão / exportação em PDF nativa do Caderno de Erros.
 */
export function ErrorNotebookPrintSheet({ model }: ErrorNotebookPrintSheetProps) {
  return (
    <article class="strategic-print-report print-report p-6 space-y-6 text-content-primary">
      <header class="border-b border-border-default pb-4 flex flex-wrap justify-between items-end gap-2">
        <div>
          <p class="print-report-meta text-xs text-content-secondary m-0">
            Extrato de Estudos · Caderno de Erros
          </p>
          <h1 class="text-2xl font-display font-semibold m-0 text-heading">{model.title}</h1>
          <p class="text-sm text-content-secondary m-0 mt-1">{model.subtitle}</p>
        </div>
        <span class="text-xs font-mono text-content-secondary">
          Gerado em {model.generatedAtLabel}
        </span>
      </header>

      {model.groups.map(group => (
        <section key={group.subjectId} class="space-y-4">
          <h2 class="text-lg font-display font-semibold border-b border-border-subtle pb-1 m-0 text-heading">
            {group.subjectName}
          </h2>

          <div class="space-y-4">
            {group.items.map(item => (
              <div
                key={item.id}
                class="p-4 rounded-default border border-border-default space-y-2 break-inside-avoid"
              >
                <div class="flex flex-wrap justify-between items-baseline gap-2">
                  <strong class="text-sm font-semibold text-content-primary">
                    {item.topicName}
                    {item.recurrenceCount > 1 ? ` (Recorrente ×${item.recurrenceCount})` : ''}
                  </strong>
                  <span class="text-xs text-content-secondary">
                    {[
                      item.dateLabel,
                      item.difficultyLabel,
                      item.categoryLabel,
                      item.statusLabel,
                      item.banca,
                      item.reference,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>

                {item.statementSummary && (
                  <p class="text-sm leading-relaxed whitespace-pre-wrap m-0">
                    {item.statementSummary}
                  </p>
                )}

                {item.imageSrc && (
                  <img
                    src={item.imageSrc}
                    alt="Imagem anexada da questão"
                    class="max-h-72 max-w-full rounded border border-border-default object-contain"
                  />
                )}

                {item.alternatives.length > 0 && (
                  <ul class="m-0 pl-4 text-xs space-y-1 text-content-secondary">
                    {item.alternatives.map(alt => (
                      <li key={alt.code}>
                        <strong>{alt.code})</strong> {alt.text || '(no enunciado/imagem)'}
                      </li>
                    ))}
                  </ul>
                )}

                {(item.bancaTrap || item.markedOptionLabel) && (
                  <div class="text-xs pt-1">
                    <strong class="text-red">
                      Armadilha / Erro
                      {item.markedOptionLabel ? ` (marcou ${item.markedOptionLabel})` : ''}:{' '}
                    </strong>
                    <span>{item.bancaTrap || '—'}</span>
                  </div>
                )}

                <div class="text-xs">
                  <strong class="text-green">
                    Gabarito / Fundamento
                    {item.correctOptionLabel ? ` (${item.correctOptionLabel})` : ''}:{' '}
                  </strong>
                  <span>{item.correctConcept}</span>
                </div>

                {item.tags.length > 0 && (
                  <p class="text-xs text-content-tertiary m-0">
                    {item.tags.map(tag => `#${tag}`).join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}
