import { Button } from '../../primitives/button.js';
import type { WeeklyNotebook } from '../../../application/questions/build-weekly-notebook.js';

const SEVERITY_LABEL = { critical: 'Crítica', high: 'Alta', medium: 'Monitorar' } as const;

/** Lista para montar o caderno de questões da semana no banco que a pessoa já usa (QC, TEC…). */
export function WeeklyNotebookCard({
  notebook,
  onCopy,
}: {
  notebook: WeeklyNotebook;
  onCopy: () => void;
}) {
  return (
    <section class="weak-topics" aria-labelledby="weeklyNotebookTitle">
      <h3 class="analytical-title" id="weeklyNotebookTitle">
        Caderno da semana
      </h3>
      {notebook.items.length === 0 ? (
        <p class="analytics-note">
          Depois que você registrar questões com tópico, aqui aparecem os tópicos que mais valem
          treino nesta semana: onde você erra mais e que mais caem na prova.
        </p>
      ) : (
        <>
          <p class="analytics-note">
            Tópicos com maior lacuna × impacto na prova
            {notebook.banca ? `, para filtrar questões da ${notebook.banca}` : ''}. Resolva no seu
            banco de questões e importe o resultado aqui.
          </p>
          <ol class="weak-topics__list">
            {notebook.items.map(item => (
              <li key={item.topicId} class="weak-topics__item">
                <span class="weak-topics__name">
                  {item.topicName} <small>{item.subjectName}</small>
                </span>
                <span class="weak-topics__acc">{SEVERITY_LABEL[item.severity]}</span>
                <span class="weak-topics__meta">
                  Gravidade <span class="weak-topics__num">{item.priority}</span>/100 · impacto na
                  prova{' '}
                  {item.examImpact == null ? (
                    'não informado'
                  ) : (
                    <>
                      <span class="weak-topics__num">{Math.round(item.examImpact)}</span>/100
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <div class="weak-topics__action">
            <Button
              type="button"
              variant="secondary"
              size="small"
              iconLeft="clipboard-text"
              onClick={onCopy}
            >
              Copiar lista
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
