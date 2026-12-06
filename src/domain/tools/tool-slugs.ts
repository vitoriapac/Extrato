export const TOOL_PAGE_SLUGS = [
  'horas-ate-a-prova',
  'ciclo-de-estudos',
  'nota-liquida-cebraspe',
  'calculadora-peso-edital',
  'meta-questoes-concurso',
  'diagnostico-plano-estudos',
  'modelo-caderno-de-erros',
  'simulador-revisao-espacada',
] as const;

export type ToolPageSlug = (typeof TOOL_PAGE_SLUGS)[number];
