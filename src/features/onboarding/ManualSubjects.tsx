import { useEffect, useRef } from 'preact/hooks';
import { Button } from '../../ui/primitives/button.js';
import { InputField } from '../../ui/primitives/input-field.js';
import type { ManualSubjectDraft } from '../../application/onboarding/manual-subject-drafts.js';

export function ManualSubjects({
  drafts,
  onChange,
}: {
  drafts: ManualSubjectDraft[];
  onChange: (drafts: ManualSubjectDraft[]) => void;
}) {
  const update = (index: number, change: Partial<ManualSubjectDraft>) =>
    onChange(drafts.map((item, i) => (i === index ? { ...item, ...change } : item)));
  // Campo novo recebe o cursor: sem isso, o que se digitava logo depois de "Adicionar" se perdia.
  const root = useRef<HTMLElement>(null);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    root.current
      ?.querySelector<HTMLInputElement>(`[data-manual-field="${focusNext.current}"]`)
      ?.focus();
    focusNext.current = null;
  });
  return (
    <section
      ref={root}
      class="grid gap-4 min-w-0 max-w-full border-t border-border-default pt-4"
      aria-label="Cadastro manual de matérias"
    >
      <p class="text-sm text-content-secondary m-0">
        Revise as matérias abaixo. Elas serão adicionadas ao continuar; o plano será criado somente
        na confirmação final.
      </p>
      {drafts.map((subject, index) => (
        <fieldset
          key={index}
          class="grid gap-3 min-w-0 max-w-full border border-border-default p-3 rounded-default"
        >
          <legend>Disciplina {index + 1}</legend>
          <InputField
            label="Nome da disciplina"
            fullWidth
            data-manual-field={`${index}`}
            value={subject.name}
            onInput={event => update(index, { name: event.currentTarget.value })}
          />
          {subject.topics.map((topic, topicIndex) => (
            <div key={topicIndex} class="flex flex-wrap items-end gap-2 min-w-0">
              <InputField
                label={`Tópico ${topicIndex + 1}`}
                fullWidth
                className="flex-1 min-w-[160px]"
                data-manual-field={`${index}-${topicIndex}`}
                value={topic}
                onInput={event =>
                  update(index, {
                    topics: subject.topics.map((value, i) =>
                      i === topicIndex ? event.currentTarget.value : value
                    ),
                  })
                }
              />
              {subject.topics.length > 1 && (
                <Button
                  variant="ghost"
                  size="small"
                  aria-label={`Remover tópico ${topicIndex + 1} da disciplina ${index + 1}`}
                  onClick={() =>
                    update(index, { topics: subject.topics.filter((_, i) => i !== topicIndex) })
                  }
                >
                  Remover
                </Button>
              )}
            </div>
          ))}
          <div class="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              size="small"
              onClick={() => {
                focusNext.current = `${index}-${subject.topics.length}`;
                update(index, { topics: [...subject.topics, ''] });
              }}
            >
              Adicionar outro tópico
            </Button>
            <Button
              variant="ghost"
              size="small"
              onClick={() => onChange(drafts.filter((_, i) => i !== index))}
            >
              Remover disciplina {index + 1}
            </Button>
          </div>
        </fieldset>
      ))}
      <Button
        variant="secondary"
        size="small"
        onClick={() => {
          focusNext.current = `${drafts.length}`;
          onChange([...drafts, { name: '', topics: [''] }]);
        }}
      >
        Adicionar outra disciplina
      </Button>
    </section>
  );
}
