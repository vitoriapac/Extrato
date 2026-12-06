/** Slugs oficiais dos hubs de carreira de editais (/editais/<carreira>). */
export const EDITAL_CAREER_SLUGS = [
  'policiais',
  'tribunais',
  'bancarios',
  'fiscais',
  'cnu',
  'petroleo-energia',
  'administrativo-legislativo',
  'exames-nacionais',
] as const;

export type EditalCareerSlug = (typeof EDITAL_CAREER_SLUGS)[number];
