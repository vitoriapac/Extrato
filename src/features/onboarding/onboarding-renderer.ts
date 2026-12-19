import { escapeHtml as defaultEscapeHtml } from '../../core/utils.js';
import { renderIconSvg } from '../../ui/primitives/icon.js';
import { DIFFICULTY_LABELS } from '../../domain/onboarding/level-labels.js';
const stepCopy: Record<string, any> = {
  goal: {
    title: 'Qual é o seu objetivo?',
    help: 'Informe a data da prova ou um prazo estimado. É com ela que o edital vira um plano semanal.',
    why: 'A data da prova permite distribuir a carga sem concentrar tudo nas últimas semanas.',
    benefits: [
      'calcular o ritmo necessário',
      'medir a urgência de cada tópico',
      'priorizar o que mais impacta a prova',
    ],
    tip: 'Sem data, você pode explorar o app, mas o plano semanal só é criado quando houver um prazo. Dá para trocar a data depois.',
  },
  availability: {
    title: 'Quanto tempo cabe na sua semana?',
    help: 'Informe horas realistas. Você poderá alterar a disponibilidade depois.',
    why: 'O plano respeita o tempo que realmente cabe na sua rotina, incluindo dias sem estudo.',
    benefits: [
      'limitar a carga diária',
      'reservar espaço para revisões',
      'identificar déficit de capacidade',
    ],
    tip: 'Prefira uma disponibilidade sustentável. Consistência costuma valer mais que uma meta difícil de manter.',
  },
  content: {
    title: 'Quais conteúdos entram no plano?',
    help: 'Importe um edital ou cadastre matérias próprias e indique o nível inicial.',
    why: 'O Extrato de Estudos usa o conteúdo selecionado para comparar domínio, importância e esforço restante.',
    benefits: [
      'gerar prioridades por tópico',
      'evitar duplicidades no edital',
      'adaptar o esforço à sua base',
    ],
    tip: 'Você pode importar apenas parte do edital e completar as disciplinas manualmente depois.',
  },
  plan: {
    title: 'Confira a capacidade e crie o primeiro plano',
    help: 'A prévia não altera seus dados. O plano só será criado após sua confirmação.',
    why: 'Esta é a conferência final entre prazo, capacidade semanal e carga estimada.',
    benefits: [
      'criar atividades para hoje',
      'distribuir teoria, questões e revisão',
      'manter margem para ajustes',
    ],
    tip: 'Nada será salvo no calendário antes da confirmação.',
  },
};
const entryStepLabels: Record<string, any> = {
  goal: 'Objetivo e data',
  availability: 'Disponibilidade',
  content: 'Edital ou matérias',
  plan: 'Prévia e Hoje',
};

export function renderOnboardingEntry(
  model: Record<string, any>,
  { escapeHtml = defaultEscapeHtml }: any = {}
) {
  const steps = model.steps || [],
    next = model.next || steps[0],
    complete = model.completed || 0,
    total = steps.length,
    title = complete ? 'Continue sua configuração' : 'Monte seu plano de estudos';
  const description = complete
    ? `Falta concluir ${escapeHtml(next?.label || 'a configuração inicial')}. Suas escolhas já feitas serão preservadas.`
    : next?.id === 'goal'
      ? 'Escolha a data da prova se já souber. Se ainda não souber, continue sem prazo e explore o app.'
      : `Roteiro de 4 etapas: comece por ${escapeHtml(next?.label || 'seu objetivo')} para transformar o edital em metas diárias na sua rotina.`;
  const progress = total ? Math.round((complete / total) * 100) : 0;
  const stepItems = steps
    .map((step: any, index: any) => {
      const status =
        step.status ||
        (step.skipped
          ? 'skipped'
          : step.complete === true || (step.complete == null && index < complete)
            ? 'complete'
            : step.id === next?.id
              ? 'current'
              : 'pending');
      return `<li class="${status === 'complete' ? 'is-complete' : status === 'current' ? 'is-next' : ''}"${status === 'current' ? ' aria-current="step"' : ''}><span aria-hidden="true">${status === 'complete' ? '✓' : status === 'skipped' ? '—' : index + 1}</span><div class="onboarding-entry-step-copy"><em>${escapeHtml(step.label || entryStepLabels[step.id] || 'Etapa')}</em><small>${status === 'complete' ? 'Concluída' : status === 'skipped' ? 'Sem data' : status === 'current' ? 'Atual' : 'Pendente'}</small></div></li>`;
    })
    .join('');
  return `<div class="onboarding-entry-copy"><div class="onboarding-entry-main"><span class="onboarding-kicker">CONFIGURAÇÃO INICIAL</span><div class="onboarding-entry-heading"><h3 id="guidedOnboardingEntryTitle">${title}</h3><span class="onboarding-entry-count">${complete} de ${total} etapas</span></div><p>${description}</p><div class="onboarding-entry-progress" role="progressbar" aria-label="Progresso da configuração inicial" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${complete}" aria-valuetext="${complete} de ${total} etapas concluídas"><span style="width:${progress}%"></span></div><ol class="onboarding-entry-steps" aria-label="Etapas da configuração">${stepItems}</ol></div></div><button class="btn ghost onboarding-entry-cta" type="button" data-guided-action="open">${complete ? 'Continuar configuração' : 'Montar meu plano'}${renderIconSvg('arrow-right', { size: 14, className: 'icon-inline icon-inline--end' })}</button>`;
}

export function renderOnboardingProgress(model: Record<string, any>) {
  return model.steps
    .map((step: any, index: any) => {
      const current = step.id === model.current?.id,
        skipped = step.skipped && index < model.currentIndex,
        complete = step.complete && index < model.currentIndex && !step.skipped,
        state = current ? 'step' : 'false';
      return `<span class="${current ? 'is-current' : complete ? 'is-complete' : skipped ? 'is-skipped' : ''}" data-onboarding-step="${step.id}" aria-current="${state}"${skipped ? ' aria-label="Data da prova, sem data"' : ''}><b>${skipped ? '—' : complete ? '✓' : index + 1}</b><em>${step.label}</em></span>`;
    })
    .join('');
}

export function renderOnboardingHelp(
  model: Record<string, any>,
  { escapeHtml = defaultEscapeHtml }: any = {}
) {
  const step = model.current || model.next || model.steps?.[0],
    copy =
      step.id === 'plan' && !model.hasGoal
        ? {
            why: 'O prazo da prova transforma sua rotina e matérias em prioridades semanais.',
            benefits: [
              'manter sua rotina e matérias salvas',
              'explorar o app sem criar um plano',
              'informar a data depois em Planejamento',
            ],
            tip: 'Sem data, o botão final abre o app sem gerar um plano semanal.',
          }
        : stepCopy[step.id] || stepCopy.goal;
  return `<span class="onboarding-kicker">POR QUE ISSO IMPORTA?</span><h3>${escapeHtml(copy.why)}</h3><ul>${copy.benefits.map((item: any) => `<li><span aria-hidden="true">✓</span>${escapeHtml(item)}</li>`).join('')}</ul><div class="onboarding-tip"><strong>Dica</strong><p>${escapeHtml(copy.tip)}</p></div>`;
}

interface PresetOptionSummary {
  id?: string;
  name?: string;
}

function presetCategoryLabel(preset: PresetOptionSummary): string {
  const id = String(preset.id || '').toLowerCase();
  if (/^(bb|caixa)-/.test(id)) return 'Carreiras Bancárias';
  if (/^(tjsp|tse|trf|trt|tre|tj)-/.test(id)) return 'Tribunais e Judiciário';
  if (/^(pcsp|prf|pf|pm|pc)-/.test(id)) return 'Carreiras Policiais';
  if (/^(rfb|sefaz|tcu|cgu)-/.test(id)) return 'Fiscal e Controle';
  if (/^(inss|correios|cnu)-/.test(id)) return 'Administrativo e Previdenciário';
  if (id.startsWith('petrobras-')) return 'Petrobras e Estatais';
  return 'Outros concursos e exames';
}

function renderGroupedPresetOptions(
  presets: PresetOptionSummary[],
  selectedPresetId: unknown,
  escapeHtml: (s: unknown) => string,
  escapeAttr: (s: unknown) => string
): string {
  const groups = new Map<string, PresetOptionSummary[]>();
  for (const item of presets || []) {
    const label = presetCategoryLabel(item);
    const list = groups.get(label) || [];
    list.push(item);
    groups.set(label, list);
  }
  return Array.from(groups.entries())
    .map(
      ([label, items]) =>
        `<optgroup label="${escapeAttr(label)}">${items
          .map(
            item =>
              `<option value="${escapeAttr(item.id)}" ${item.id === selectedPresetId ? 'selected' : ''}>${escapeHtml(String(item.name || '').replace('Tecnologia da Informação', 'TI'))}</option>`
          )
          .join('')}</optgroup>`
    )
    .join('');
}

export function renderOnboardingContent(
  model: Record<string, any>,
  {
    escapeHtml = defaultEscapeHtml,
    escapeAttr = escapeHtml,
    formatMinutes = (value: unknown) => `${value} min`,
  }: any = {}
) {
  const step = model.current || model.next || model.steps?.[0],
    copy = stepCopy[step.id] || stepCopy.goal;
  if (step.id === 'goal') {
    const shortcuts = (model.dateShortcuts || [])
      .map((shortcut: any) => {
        const isActive = shortcut.offsetDays === model.activeDateShortcut;
        return `<button type="button" class="btn ghost small guided-shortcut-btn${isActive ? ' is-active' : ''}" data-guided-date-offset="${shortcut.offsetDays}" aria-pressed="${isActive}" aria-label="Definir data para ${escapeAttr(shortcut.label)} (${escapeAttr(shortcut.sublabel)})">${escapeHtml(shortcut.label)} <small>(${escapeHtml(shortcut.sublabel)})</small></button>`;
      })
      .join('');
    const shortcutsGroup = shortcuts
      ? `<div class="guided-date-shortcuts" role="group" aria-label="Atalhos de data da prova"><span class="guided-shortcut-title">Ainda sem data? Escolha um prazo estimado:</span><div class="guided-shortcut-chips">${shortcuts}</div></div>`
      : '';
    const customExamField =
      model.presetId === 'custom'
        ? `<label for="guidedCustomExamName">Nome do concurso ou exame<input id="guidedCustomExamName" type="text" placeholder="Ex: OAB, Residência Médica, Vestibular..." value="${escapeAttr(model.customExamName || '')}"></label>`
        : '';
    const profileButtons = (model.candidateProfiles || [])
      .map((profile: any) => {
        const isActive = profile.id === model.candidateProfile;
        return `<button type="button" class="btn ghost small guided-preset-btn${isActive ? ' is-active' : ''}" data-guided-candidate-profile="${escapeAttr(profile.id)}" aria-pressed="${isActive}" title="${escapeAttr(profile.description)}">${escapeHtml(profile.label)}</button>`;
      })
      .join('');
    // O title só aparece ao passar o mouse: a explicação do perfil escolhido fica à vista.
    const hintText = guidedProfileHintText(model);
    const profileHint = hintText
      ? `<p class="guided-profile-hint">${escapeHtml(hintText)}</p>`
      : '';
    const profileField = profileButtons
      ? `<div class="guided-date-shortcuts" role="group" aria-label="Seu momento de preparação"><span class="guided-shortcut-title">Seu momento de preparação</span><div class="guided-shortcut-chips">${profileButtons}</div>${profileHint}</div>`
      : '';
    const bancaOptions = (model.knownBancas || [])
      .map(
        (banca: string) =>
          `<option value="${escapeAttr(banca)}" ${banca === model.examBanca ? 'selected' : ''}>${escapeHtml(banca)}</option>`
      )
      .join('');
    const bancaField = `<label for="guidedExamBanca">Banca examinadora (opcional)<select id="guidedExamBanca" aria-label="Banca examinadora"><option value="" ${!model.examBanca ? 'selected' : ''}>Não definida</option>${bancaOptions}</select></label>`;
    return `<div class="guided-onboarding-panel"><h3>${copy.title}</h3><p>${copy.help}</p><div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><label for="guidedExamSearch">Filtrar concurso ou área (opcional)<input id="guidedExamSearch" type="search" placeholder="Ex.: Banco do Brasil, PF, INSS, TJ..." aria-label="Filtrar lista de concursos"></label><label for="guidedExamPreset">Concurso ou exame<select id="guidedExamPreset" aria-label="Concurso do primeiro acesso"><option value="undecided" ${!model.presetId || model.presetId === 'undecided' ? 'selected' : ''}>Ainda não escolhi um concurso</option>${renderGroupedPresetOptions(model.presets, model.presetId, escapeHtml, escapeAttr)}<option value="custom" ${model.presetId === 'custom' ? 'selected' : ''}>Outro concurso ou exame...</option></select></label></div><p id="guidedExamSearchHint" class="guided-search-hint" role="status" hidden></p>${customExamField}<div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><label for="guidedExamDate">Data da prova<input id="guidedExamDate" type="date" min="${escapeAttr(model.today)}" value="${escapeAttr(model.examDate || '')}"></label>${bancaField}</div>${shortcutsGroup}${profileField}</div>`;
  }
  if (step.id === 'availability') {
    const presets = (model.availabilityPresets || [])
      .map((preset: any) => {
        const isActive = preset.id === model.activeAvailabilityPreset;
        return `<button type="button" class="btn ghost small guided-preset-btn${isActive ? ' is-active' : ''}" data-guided-availability-preset="${escapeAttr(preset.id)}" aria-pressed="${isActive}" aria-label="Aplicar rotina ${escapeAttr(preset.label)}">${escapeHtml(preset.label)}</button>`;
      })
      .join('');
    const presetsGroup = presets
      ? `<div class="guided-routine-presets" role="group" aria-label="Rotinas sugeridas"><span class="guided-shortcut-title">Rotinas sugeridas em 1 clique:</span><div class="guided-shortcut-chips">${presets}</div></div>`
      : '';
    const sustainabilityCallout = model.routineSustainability?.isExcessive
      ? `<div class="guided-sustainability-callout" data-sustainability="${escapeAttr(model.routineSustainability.statusTag)}"><strong>${renderIconSvg('bulb', { size: 14, className: 'shrink-0' })}<span>Dica de sustentabilidade (${escapeHtml(model.routineSustainability.statusTag)}):</span></strong><p>${escapeHtml(model.routineSustainability.feedbackMessage)}</p></div>`
      : '';
    const customizeOpen = model.availableMinutes > 0 && !model.activeAvailabilityPreset;
    const summaryLine = model.availabilitySummary
      ? `<small class="guided-capacity-summary">${escapeHtml(model.availabilitySummary)}</small>`
      : '';
    return `<div class="guided-onboarding-panel"><h3>${copy.title}</h3><p>${copy.help}</p>${presetsGroup}<div class="guided-capacity"><div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1"><strong>${formatMinutes(model.availableMinutes)}</strong><span>de capacidade semanal</span></div>${summaryLine}</div><details id="guidedAvailabilityDetails" class="grid gap-3 border-t border-border-default pt-3"${customizeOpen ? ' open' : ''}><summary class="guided-disclosure-summary"><span>Personalizar dias e horários</span>${renderIconSvg('chevron-down', { size: 16, className: 'guided-disclosure-chevron' })}</summary><div class="grid gap-4 pt-3"><div class="guided-availability">${model.weekdays.map((item: any) => `<label for="guided-day-${item.day}"><span>${escapeHtml(item.label)}</span><input id="guided-day-${item.day}" type="number" min="0" max="24" step="0.25" value="${item.hours}" data-guided-day="${item.day}" aria-label="Horas disponíveis em ${escapeAttr(item.label)}"><small>h</small></label>`).join('')}</div><button type="button" class="btn ghost small justify-self-start inline-flex items-center gap-1.5" data-guided-action="rest-sunday" aria-label="Zerar domingo para descanso semanal">${renderIconSvg('sun', { size: 14, className: 'shrink-0' })}<span>Folga aos domingos</span></button></div></details>${sustainabilityCallout}</div>`;
  }
  if (step.id === 'content') {
    const beginner = (model.candidateProfile || 'iniciante') === 'iniciante';
    // O botão em lote mostra o nível que todas as matérias já têm (antes nenhum aparecia marcado).
    const pressed = (level: string) => {
      const on = model.subjects.every((subject: { level?: string }) => subject.level === level);
      return ` aria-pressed="${on}"${on ? ' data-active="true"' : ''}`;
    };
    const bulkLevels = model.subjects.length
      ? `<div class="guided-bulk-levels" role="group" aria-label="Nivelamento rápido"><span>Aplicar a todas:</span><button type="button" class="btn ghost small" data-guided-bulk-level="Médio"${pressed('Médio')}>${DIFFICULTY_LABELS.Médio}${beginner ? '' : ' (Recomendado)'}</button><button type="button" class="btn ghost small" data-guided-bulk-level="Difícil"${pressed('Difícil')}>${DIFFICULTY_LABELS.Difícil}${beginner ? ' (Recomendado)' : ''}</button><button type="button" class="btn ghost small" data-guided-bulk-level="Fácil"${pressed('Fácil')}>${DIFFICULTY_LABELS.Fácil}</button></div>`
      : '';
    const starterPacks = model.starterPacks || [];
    const selectedPath = (model.contentPaths || []).find((path: any) => path.primary);
    const recommendedPack = !model.subjects.length && !selectedPath ? starterPacks[0] : null;
    const renderPack = (pack: any) => {
      const subjectsBadges = (pack.subjects || [])
        .map(
          (subject: any) =>
            `<span class="guided-pack-subject-tag text-xs px-2 py-1 rounded bg-surface-subtle text-content-secondary border border-border-subtle inline-flex items-center max-w-full leading-tight">${escapeHtml(subject.name)}</span>`
        )
        .join('');
      const subjectsList = subjectsBadges
        ? `<div class="guided-starter-pack-subjects mt-2 flex flex-wrap gap-1.5" aria-label="Disciplinas inclusas">${subjectsBadges}</div>`
        : '';
      const badgeHtml = pack.badge
        ? `<span class="status-badge status-badge--success">${escapeHtml(pack.badge)}</span>`
        : '';
      return `<button type="button" class="guided-starter-pack-btn" data-guided-starter-pack="${escapeAttr(pack.id)}" aria-label="Adicionar matérias do pacote ${escapeAttr(pack.name)}"><div class="guided-starter-pack-copy"><div class="guided-starter-pack-head"><strong>${escapeHtml(pack.name)}</strong>${badgeHtml}</div><small>${escapeHtml(pack.description)}</small>${subjectsList}</div><span class="guided-starter-pack-cta">Adicionar matérias${renderIconSvg('arrow-right', { size: 14, className: 'icon-inline icon-inline--end' })}</span></button>`;
    };
    const recommendedHtml = selectedPath
      ? `<div class="guided-starter-packs" role="group" aria-label="Ação recomendada"><span class="guided-shortcut-title">Comece pelo edital escolhido</span><div class="study-plan-actions"><button type="button" class="btn" data-guided-action="${escapeAttr(selectedPath.action)}">${escapeHtml(selectedPath.label)}</button></div></div>`
      : recommendedPack
        ? `<div class="guided-starter-packs" role="group" aria-label="Sugestão para começar"><span class="guided-shortcut-title">Sugestão para começar</span><div class="guided-starter-pack-list">${renderPack(recommendedPack)}</div><p class="text-sm text-content-secondary m-0">Esse pacote é geral. Se seu concurso for de outra área, você pode escolher outro caminho.</p></div>`
        : '';
    const alternativePacks = starterPacks.filter((pack: any) => pack !== recommendedPack);
    const alternativePaths = (model.contentPaths || []).filter(
      (path: any) => path !== selectedPath
    );
    const alternativesHtml =
      alternativePacks.length || alternativePaths.length
        ? `<details class="guided-content-alternatives grid gap-3 border-t border-border-default pt-3"><summary class="guided-disclosure-summary"><span>Escolher outra forma de adicionar conteúdo</span>${renderIconSvg('chevron-down', { size: 16, className: 'guided-disclosure-chevron' })}</summary>${alternativePacks.length ? `<div class="guided-starter-pack-list">${alternativePacks.map(renderPack).join('')}</div>` : ''}${alternativePaths.length ? `<div class="study-plan-actions">${alternativePaths.map((path: any) => `<button type="button" class="btn ghost" data-guided-action="${escapeAttr(path.action)}">${escapeHtml(path.label)}</button>`).join('')}</div>` : ''}</details>`
        : '';
    const levelsHtml = model.subjects.length
      ? `${bulkLevels}<div class="guided-levels"><p><strong>Nível inicial por disciplina</strong></p>${model.subjects.map((subject: any) => `<label for="guided-level-${escapeAttr(subject.id)}"><span>${escapeHtml(subject.name)}</span><select id="guided-level-${escapeAttr(subject.id)}" data-guided-level="${escapeAttr(subject.id)}"><option value="Fácil" ${subject.level === 'Fácil' ? 'selected' : ''}>${DIFFICULTY_LABELS.Fácil}</option><option value="Médio" ${subject.level === 'Médio' ? 'selected' : ''}>${DIFFICULTY_LABELS.Médio}</option><option value="Difícil" ${subject.level === 'Difícil' ? 'selected' : ''}>${DIFFICULTY_LABELS.Difícil}</option></select></label>`).join('')}</div>`
      : '<div class="upcoming-empty">Escolha a sugestão ou abra outras formas de adicionar conteúdo.</div>';
    return `<div class="guided-onboarding-panel"><h3>${copy.title}</h3><p>${copy.help}</p>${recommendedHtml}${alternativesHtml}${levelsHtml}</div>`;
  }
  const activities = (model.firstActivities || [])
    .map(
      (item: any) =>
        `<li><span><strong>${escapeHtml(item.subject)}</strong><small>${escapeHtml(item.topic)}</small></span><b>${item.minutes} min</b></li>`
    )
    .join('');
  const feasibilityHtml = model.planFeasibility
    ? `<div class="guided-feasibility-card" data-feasibility="${escapeAttr(model.planFeasibility.status)}"><div class="guided-feasibility-header"><span class="status-badge ${model.planFeasibility.status === 'comfortable' || model.planFeasibility.status === 'balanced' ? 'status-badge--success' : 'status-badge--warning'}">${escapeHtml(model.planFeasibility.badgeText)}</span><p class="guided-feasibility-message">${escapeHtml(model.planFeasibility.verdictMessage)}</p></div></div>`
    : '';
  const lightAllocationNote = model.hasLightStarterAllocation
    ? `<p class="guided-flexibility-note text-xs text-content-secondary mt-2 leading-relaxed">${renderIconSvg('bulb', { size: 14, className: 'shrink-0 mt-0.5' })}<span class="min-w-0"><strong>Carga inicial leve:</strong> Com os tópicos atuais e um prazo longo, a semana começa enxuta. Adicione mais tópicos ou seu edital completo na aba <strong>Disciplinas</strong> quando quiser preencher o restante da sua disponibilidade.</span></p>`
    : '';
  const atFreeSubjectLimit = (model.subjects || []).length >= 8;
  const flexibilityCopy = atFreeSubjectLimit
    ? 'Você poderá editar tópicos, reorganizar matérias ou ajustar sua rotina semanal a qualquer momento na aba Disciplinas.'
    : 'Você poderá adicionar novas matérias, editar tópicos ou ajustar sua rotina semanal a qualquer momento na aba Disciplinas.';
  const flexibilityNote = `<p class="guided-flexibility-note text-xs text-content-secondary mt-3 leading-relaxed">${renderIconSvg('info-circle', { size: 14, className: 'shrink-0 mt-0.5' })}<span class="min-w-0"><strong>Total flexibilidade:</strong> ${flexibilityCopy}</span></p>`;
  const title = model.hasGoal ? copy.title : 'Falta só o prazo da prova';
  const help = model.hasGoal
    ? copy.help
    : 'Sem data de prova, o plano precisa de um prazo. Use um prazo estimado de 6 meses (dá para trocar depois em Planejamento) ou explore o app sem plano.';
  const examDate = /^\d{4}-\d{2}-\d{2}$/.test(model.examDate || '')
    ? model.examDate.split('-').reverse().join('/')
    : 'Não informada';
  // Prazo vindo do atalho "6 meses"/"1 ano" sem data publicada: diz que é estimado.
  const examLabel = model.activeDateShortcut ? 'Prazo estimado' : 'Prova';
  const subjectNames = (model.subjects || [])
    .map((subject: any) => escapeHtml(subject.name))
    .join(', ');
  const ratios = model.activityMixRatios ||
    model.bancaStrategy?.ratios || { theory: 0.45, questions: 0.4, reviews: 0.15 };
  const tPct = Math.round((Number(ratios.theory) || 0) * 100);
  const qPct = Math.round((Number(ratios.questions) || 0) * 100);
  const rPct = Math.round((Number(ratios.reviews) || 0) * 100);
  const blocksHtml = (model.bancaStrategy?.recommendedBlocks || [])
    .map((block: string) => `<span class="status-badge">${escapeHtml(block)}</span>`)
    .join(' ');
  const weeksLabel =
    model.weeksUntilExam == null
      ? ''
      : ` (${model.weeksUntilExam} ${model.weeksUntilExam === 1 ? 'semana' : 'semanas'})`;
  const strategyHtml = `<section class="guided-feasibility-card" aria-labelledby="guidedStrategyMixTitle"><div class="guided-feasibility-header"><strong id="guidedStrategyMixTitle">Proporção sugerida (${escapeHtml(model.effectivePhase?.label || 'Construção')}${model.examBanca ? ` · ${escapeHtml(model.examBanca)}` : ''})</strong><p class="guided-feasibility-message">${escapeHtml(model.bancaStrategy?.focusNote || '')}</p>${blocksHtml ? `<div class="flex flex-wrap gap-1.5 mt-1">${blocksHtml}</div>` : ''}</div><details class="guided-strategy-details border-t border-border-default pt-2 mt-1"><summary class="guided-disclosure-summary"><span class="guided-strategy-summary-text">${tPct}% Teoria · ${qPct}% Questões · ${rPct}% Revisões — Ajustar</span>${renderIconSvg('chevron-down', { size: 16, className: 'guided-disclosure-chevron' })}</summary><div class="grid grid-cols-3 gap-2 pt-3"><label class="text-xs" for="guidedRatioTheory">Teoria (%)<input id="guidedRatioTheory" type="number" min="0" max="100" step="5" value="${tPct}" data-guided-ratio="theory" aria-label="Percentual de teoria"></label><label class="text-xs" for="guidedRatioQuestions">Questões (%)<input id="guidedRatioQuestions" type="number" min="0" max="100" step="5" value="${qPct}" data-guided-ratio="questions" aria-label="Percentual de questões"></label><label class="text-xs" for="guidedRatioReviews">Revisões (%)<input id="guidedRatioReviews" type="number" min="0" max="100" step="5" value="${rPct}" data-guided-ratio="reviews" aria-label="Percentual de revisões"></label></div></details></section>`;
  return `<div class="guided-onboarding-panel"><h3>${title}</h3><p>${help}</p><p class="guided-plan-overview">${examLabel}: <strong>${escapeHtml(examDate)}</strong>${escapeHtml(weeksLabel)} · Matérias: ${subjectNames || 'Nenhuma'}</p><div class="study-plan-summary onboarding-plan-summary"><div><strong>${formatMinutes(model.availableMinutes)}</strong><span>capacidade semanal</span></div><div><strong>${formatMinutes(model.weeklyPlannedMinutes || 0)}</strong><span>alocado na semana</span></div><div><strong>${model.topicCount}</strong><span>tópicos ativos</span></div><div><strong>${formatMinutes(model.estimatedNeedMinutes)}</strong><span>carga estimada</span></div></div>${feasibilityHtml}${lightAllocationNote}${strategyHtml}${activities ? `<section class="onboarding-first-activities" aria-labelledby="onboardingFirstActivitiesTitle"><h4 id="onboardingFirstActivitiesTitle">Distribuição semanal por tópico</h4><ul>${activities}</ul>${(model.leftOutSubjects || []).length ? `<p class="guided-flexibility-note text-xs text-content-secondary m-0">${renderIconSvg('info-circle', { size: 14, className: 'shrink-0 mt-0.5' })}<span class="min-w-0"><strong>Fora do plano:</strong> ${model.leftOutSubjects.map((name: string) => escapeHtml(name)).join(', ')}. Elas não entram no estudo agora. O plano gratuito acompanha até 8 matérias; para trocar, arquive uma em Disciplinas.</span></p>` : ''}${model.moreActivitiesCount ? `<p class="text-xs text-content-secondary m-0">e mais ${model.moreActivitiesCount} ${model.moreActivitiesCount === 1 ? 'tópico' : 'tópicos'} na semana</p>` : ''}</section>` : ''}${flexibilityNote}${
    model.canCreatePlan
      ? '<p class="confidence-note">Os minutos acima são alocações semanais por tópico. A distribuição diária divide essa carga em atividades conforme a disponibilidade.</p>'
      : model.canConfigurePlan
        ? `<div class="availability-warning"><p>Não há atividade elegível nesta proposta. ${model.planReasons
            .map((reason: any) =>
              escapeHtml(
                typeof reason === 'string' ? reason : reason.message || reason.reason || ''
              )
            )
            .filter(Boolean)
            .join(
              ' · '
            )}</p><div class="study-plan-actions"><button class="btn ghost small" data-guided-action="manual">Revisar tópicos e pré-requisitos</button><button class="btn ghost small" data-guided-action="availability">Ajustar disponibilidade</button></div></div>`
        : model.canExploreWithoutPlan
          ? '<p class="availability-warning">A rotina e as matérias estão prontas. Você poderá criar o plano depois de informar a data da prova em Planejamento.</p>'
          : '<p class="availability-warning">Complete data, disponibilidade e conteúdo antes de criar o plano.</p>'
  }</div>`;
}

const BLOCKED_REASONS: Record<string, any> = {
  goal: 'Informe a data da prova para continuar.',
  availability: 'Defina horas em pelo menos um dia para continuar.',
  content: 'Escolha um edital, importe um arquivo ou cadastre matérias para ver a prévia.',
  plan: 'Revise a prévia: ainda não há atividades elegíveis para criar o plano.',
};
// A disabled primary action always says why, next to the button and through aria-describedby.
export function onboardingBlockedReason(model: Record<string, any>) {
  const id = model.current?.id || 'goal',
    ready =
      id === 'content'
        ? model.hasContent
        : id === 'plan'
          ? model.canCreatePlan || model.canExploreWithoutPlan
          : model.canAdvance;
  return id === 'content' && model.manualDraftError
    ? model.manualDraftError
    : ready
      ? ''
      : BLOCKED_REASONS[id] || '';
}
/** Rótulo do botão de avançar; o controller o reaplica quando a data muda sem re-render. */
export function onboardingNextLabel(model: Record<string, any>) {
  const id = model.current?.id || 'goal';
  if (id === 'content') return 'Ver prévia';
  return id === 'goal' && !model.hasGoal ? 'Continuar sem data' : 'Continuar';
}
export function renderOnboardingActions(model: Record<string, any>) {
  const reason = onboardingBlockedReason(model),
    hint = reason ? `<p class="guided-action-hint" id="guidedActionHint">${reason}</p>` : '',
    described = reason ? ' aria-describedby="guidedActionHint"' : '';
  return hint + renderOnboardingButtons(model).replace(/ disabled>/, ` disabled${described}>`);
}
function renderOnboardingButtons(model: Record<string, any>) {
  const id = model.current?.id || 'goal',
    previous =
      model.currentIndex > 0
        ? '<button class="btn ghost" data-guided-action="back">← Voltar</button>'
        : '<button class="btn ghost" data-guided-action="cancel">Cancelar</button>';
  if (id === 'content')
    return `${previous}<button class="btn" data-guided-action="next" ${model.hasContent ? '' : 'disabled'}>${onboardingNextLabel(model)}${renderIconSvg('arrow-right', { size: 14, className: 'icon-inline icon-inline--end' })}</button>`;
  if (id === 'plan' && model.canExploreWithoutPlan)
    return `${previous}<button class="btn ghost" data-guided-action="explore-no-plan">Explorar sem plano</button><button class="btn" data-guided-action="estimate-date">Usar prazo de 6 meses e criar plano</button>`;
  if (id === 'plan')
    return `${previous}<button class="btn" data-guided-action="create-plan" ${model.canCreatePlan ? '' : 'disabled'}>Confirmar e criar meu plano</button>`;
  return `${previous}<button class="btn${onboardingNextLabel(model) === 'Continuar sem data' ? ' ghost' : ''}" data-guided-action="next" ${model.canAdvance ? '' : 'disabled'}>${onboardingNextLabel(model)}${renderIconSvg('arrow-right', { size: 14, className: 'icon-inline icon-inline--end' })}</button>`;
}

/** Texto do perfil no passo 1: mesmo número da prévia (perfil, fase e banca), para não prometer outra divisão. */
type HintRatios = { theory: number; questions: number; reviews: number };
export function guidedProfileHintText(model: {
  candidateProfiles?: ReadonlyArray<{
    id: string;
    audience?: string;
    constructionRatios?: HintRatios;
  }>;
  candidateProfile?: string;
  activityMixRatios?: HintRatios | null;
  examBanca?: string | null;
  bancaStrategy?: { recommendedBlocks?: readonly string[] } | null;
}): string {
  const activeProfile =
    (model.candidateProfiles || []).find(p => p.id === model.candidateProfile) ||
    model.candidateProfiles?.[0];
  if (!activeProfile?.audience) return '';
  const ratios = model.activityMixRatios || activeProfile.constructionRatios;
  if (!ratios) return `${activeProfile.audience}.`;
  const bancaNote =
    model.examBanca && model.bancaStrategy?.recommendedBlocks?.length
      ? ` (ajustado à banca ${model.examBanca})`
      : '';
  return `${activeProfile.audience}. Seu tempo fica em ${Math.round(ratios.theory * 100)}% teoria, ${Math.round(ratios.questions * 100)}% questões e ${Math.round(ratios.reviews * 100)}% revisões${bancaNote}.`;
}
