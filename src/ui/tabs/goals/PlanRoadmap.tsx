import { InputField } from '../../primitives/input-field.js';

export interface PlanRoadmapProps {
  hasExamDate: boolean;
  hasHours: boolean;
  hasContent?: boolean;
  hasPlan: boolean;
}

/** Roteiro do perfil vazio: os mesmos 4 passos do assistente de primeiro acesso. Só o passo atual tem ação. */
export function PlanRoadmap({
  hasExamDate,
  hasHours,
  hasContent = false,
  hasPlan,
}: PlanRoadmapProps) {
  const steps = [
    {
      done: hasExamDate,
      label: 'Data da prova',
      // O campo do cabeçalho fica oculto fora da Visão geral: a data se define aqui mesmo.
      action: (
        <InputField
          label="Data da prova"
          size="compact"
          className="plan-roadmap__date"
          type="date"
          aria-label="Data da prova"
          data-delegated-change="setRoadmapExamDate(this.value)"
        />
      ),
    },
    {
      done: hasHours,
      label: 'Horas por dia',
      action: (
        <button class="btn" type="button" data-delegated-click="openAvailabilityAdjust()">
          Informar horas por dia
        </button>
      ),
    },
    {
      done: hasContent,
      label: 'Edital ou matérias',
      action: (
        <button class="btn" type="button" data-delegated-click="openOnboardingContent()">
          Montar edital ou matérias
        </button>
      ),
    },
    {
      done: hasPlan,
      label: 'Plano da semana',
      action: (
        <button class="btn" type="button" data-delegated-click="calculateStudyPlanPreview()">
          Calcular proposta semanal
        </button>
      ),
    },
  ];
  const current = steps.findIndex(step => !step.done);
  if (current === -1) return null;
  return (
    <section class="plan-roadmap" aria-labelledby="planRoadmapTitle">
      <h4 class="plan-roadmap__title" id="planRoadmapTitle">
        Monte seu plano em 4 passos
      </h4>
      {/* Mesmo caminho do cartão de boas-vindas: o assistente retoma do passo que falta. */}
      <p class="plan-roadmap__guided">
        Prefere ir passo a passo?{' '}
        <button class="btn ghost small" type="button" data-delegated-click="openGuidedOnboarding()">
          Fazer no assistente guiado
        </button>
      </p>
      <ol class="plan-roadmap__steps">
        {steps.map((step, index) => (
          <li
            class={`plan-roadmap__step${step.done ? ' is-done' : index === current ? ' is-current' : ''}`}
            aria-current={index === current ? 'step' : undefined}
          >
            <span class="plan-roadmap__mark" aria-hidden="true">
              {step.done ? '✓' : index + 1}
            </span>
            <span class="plan-roadmap__label">
              {step.label}
              <small>{step.done ? 'Feito' : index === current ? 'Próximo passo' : 'Depois'}</small>
            </span>
            {index === current && <span class="plan-roadmap__action">{step.action}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
