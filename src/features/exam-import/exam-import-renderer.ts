import { escapeHtml as defaultEscapeHtml } from '../../core/utils.js';
export function renderPresetStep(
  model: Record<string, any>,
  { escapeHtml = defaultEscapeHtml, escapeAttr = escapeHtml }: any = {}
) {
  return `<p>Escolha o concurso. Os presets usam o catálogo mestre versão ${escapeHtml(model.preset?.version || '')}.</p><div class="exam-import-tools"><input type="search" id="examPresetSearch" value="${escapeAttr(model.presetQuery || '')}" placeholder="Buscar concurso, órgão ou cargo..." aria-label="Buscar concurso"></div>${model.presetQuery && !(model.presets || []).length ? '<p class="form-hint">Nenhum concurso encontrado. Tente outro nome, órgão ou banca.</p>' : ''}<div class="exam-preset-list">${(
    model.presets || []
  )
    .map((item: any) => {
      const subjectCount = item.subjects?.length || item.subjectCount || 0;
      const topicCount = item.subjects?.length
        ? item.subjects.reduce((sum: any, subject: any) => sum + (subject.topics || []).length, 0)
        : item.topicCount || 0;
      return `<label class="exam-choice"><input type="radio" name="examPreset" value="${escapeAttr(item.id)}" ${item.id === model.preset?.id ? 'checked' : ''}><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.description || '')}${subjectCount ? ` · ${subjectCount} disciplinas · ${topicCount} tópicos · versão ${escapeHtml(item.version || '')}` : ''}</small></span></label>`;
    })
    .join('')}</div>`;
}
export function renderSelectionStep(
  model: Record<string, any>,
  {
    escapeHtml = defaultEscapeHtml,
    escapeAttr = escapeHtml,
    renderBadges = (topic: Record<string, any>) => escapeHtml(topic.scopeLabel || ''),
  }: any = {}
) {
  if (!model.preset?.subjects?.length && !(model.visibleSubjects || []).length)
    return '<p>O modelo vazio não adiciona disciplinas. Você poderá cadastrá-las manualmente.</p>';
  // Filtros BB/Caixa só fazem sentido para os escopos realmente presentes no edital selecionado.
  const presetTags: string[] = model.preset?.examTags || [];
  const hasBb = !presetTags.length || presetTags.includes('bb-escriturario');
  const hasCaixa = !presetTags.length || presetTags.includes('caixa-tbn');
  const hasCaixaTi = !presetTags.length || presetTags.includes('caixa-tbn-ti');
  const bankFilterButtons = [
    hasBb && (hasCaixa || hasCaixaTi)
      ? '<button class="btn ghost small" data-exam-select="common">Somente comuns</button>'
      : '',
    hasBb ? '<button class="btn ghost small" data-exam-select="bb">Somente BB</button>' : '',
    hasCaixa || hasCaixaTi
      ? '<button class="btn ghost small" data-exam-select="caixa">Somente Caixa</button>'
      : '',
    hasCaixaTi
      ? '<button class="btn ghost small" data-exam-select="caixa-ti">Somente Caixa TI</button>'
      : '',
  ]
    .filter(Boolean)
    .join('');
  const beyondLimit: string[] = model.stepLimitNotice?.beyondLimit || [];
  const leftOut: string[] = model.stepLimitNotice?.leftOut || [];
  const names = (list: string[]) => list.map(name => escapeHtml(name)).join(', ');
  const limitTitle = `<strong>Seu plano gratuito acompanha até ${model.stepLimitNotice?.subjectLimit} disciplinas.</strong>`;
  const stepLimitBanner = beyondLimit.length
    ? `<div class="exam-import-limit" role="status">${limitTitle}<p>Você marcou mais do que cabe. Pelo peso na prova (quantas questões valem), ${beyondLimit.length === 1 ? 'ficaria de fora' : 'ficariam de fora'}: ${names(beyondLimit)}. Desmarque outra disciplina para manter ${beyondLimit.length === 1 ? 'esta' : 'estas'}.</p></div>`
    : leftOut.length
      ? `<div class="exam-import-limit" role="status">${limitTitle}<p>Deixamos marcadas as de maior peso na prova (as que valem mais questões). ${leftOut.length === 1 ? 'Ficou desmarcada' : 'Ficaram desmarcadas'}: ${names(leftOut)}.</p><p>Quer outra? Desmarque uma e marque a que preferir. As desmarcadas entram no Pro ou quando você arquivar uma disciplina.</p></div>`
      : '';
  return `<p>Selecione as disciplinas e os tópicos que deseja importar.</p><div class="exam-import-tools"><input type="search" id="examImportSearch" value="${escapeAttr(model.query || '')}" placeholder="Buscar disciplina, tópico, alias ou origem..." aria-label="Buscar no edital"><div><button class="btn ghost small" data-exam-select="all">Selecionar tudo</button>${bankFilterButtons}<button class="btn ghost small" data-exam-select="none">Limpar</button></div></div>${stepLimitBanner}<div class="exam-selection-count">${model.selectedTopics || 0} de ${model.totalTopics || 0} tópicos selecionados</div><div class="exam-subject-list">${(model.visibleSubjects || []).map((subject: any) => `<section class="exam-subject-choice"><label><input type="checkbox" data-exam-subject="${escapeAttr(subject.id)}" ${subject.checked ? 'checked' : ''}><span>${escapeHtml(subject.name)} <small>${subject.selectedCount || 0} / ${subject.totalCount || 0} selecionados</small></span></label><div class="exam-topic-list">${(subject.topics || []).map((topic: any) => `<label><input type="checkbox" data-exam-topic="${escapeAttr(topic.key)}" ${topic.checked ? 'checked' : ''}><span>${escapeHtml(topic.name)} <small>${renderBadges(topic)}</small></span></label>`).join('')}</div></section>`).join('')}</div>`;
}
export function renderPreviewStep(
  model: Record<string, any>,
  { escapeHtml = defaultEscapeHtml, sourceLabel = (value: unknown) => value }: any = {}
) {
  const preview = model.preview || {},
    total = (preview.addedTopics || 0) + (preview.existingTopics || 0);
  const subjects = (preview.addedSubjects || 0) + (preview.existingSubjects || 0);
  const beyondLimit: string[] = preview.beyondLimit || [];
  const limitNotice = beyondLimit.length
    ? `<div class="exam-import-limit" role="status"><strong>Seu plano acompanha até ${preview.subjectLimit} disciplinas.</strong><p>Entram as de maior peso na prova. ${beyondLimit.length === 1 ? 'Fica' : 'Ficam'} para o Pro: ${beyondLimit.map(name => escapeHtml(name)).join(', ')}.</p><p>Para escolher outras, volte e desmarque as que você não quer agora.</p></div>`
    : '';
  const card = (count: number, one: string, many: string) =>
    `<div><strong>${count}</strong><br>${count === 1 ? one : many}</div>`;
  const existing = preview.existingTopics || 0;
  const hasExisting = existing > 0 || (preview.existingSubjects || 0) > 0;
  const summaryCards = hasExisting
    ? `${card(subjects, 'disciplina', 'disciplinas')}${card(total, 'tópico', 'tópicos')}${card(preview.addedSubjects || 0, 'disciplina nova', 'disciplinas novas')}${card(preview.addedTopics || 0, 'tópico novo', 'tópicos novos')}${existing ? card(existing, 'tópico que você já tinha', 'tópicos que você já tinha') : ''}`
    : `${card(preview.addedSubjects || 0, 'disciplina nova', 'disciplinas novas')}${card(preview.addedTopics || 0, 'tópico novo', 'tópicos novos')}`;
  return `${limitNotice}<p>Confira o que entra no seu estudo.</p><div class="exam-import-summary">${summaryCards}</div><p class="form-hint">Seu progresso, suas sessões e revisões continuam como estão.</p>${preview.sources?.length ? `<p class="form-hint">Fonte: ${preview.sources.map((source: any) => escapeHtml(sourceLabel(source))).join(' · ')}</p>` : ''}${(preview.warnings || []).map((item: any) => `<p class="form-hint">${escapeHtml(item)}</p>`).join('')}`;
}
export function renderExamImport(model: Record<string, any>, options: any = {}) {
  if (model.step === 1) return renderPresetStep(model, options);
  if (model.step === 2) return renderSelectionStep(model, options);
  return renderPreviewStep(model, options);
}
export function syncExamSubjectCheckboxes(
  document: Document,
  state: { subjectIds: Set<string>; topicIds: Set<string> },
  preset: Record<string, any>
) {
  document.querySelectorAll('[data-exam-subject]').forEach((input: any) => {
    const subject = (preset?.subjects || []).find(
        (item: any) => item.id === input.dataset.examSubject
      ),
      keys = (subject?.topics || []).map((topic: any) => `${subject.id}:${topic.id}`),
      count = keys.filter((key: any) => state.topicIds.has(key)).length;
    input.checked = keys.length > 0 && count === keys.length;
    input.indeterminate = count > 0 && count < keys.length;
  });
}
