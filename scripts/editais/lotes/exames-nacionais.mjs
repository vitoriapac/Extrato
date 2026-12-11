// Exames Nacionais: OAB 1ª Fase (FGV, 80 questões) e ENEM Matriz de Referência (INEP, 180 questões + Redação).
import { openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor, removeBuiltin } from '../lib/register.mjs';

const d = (subject, items) => ({ name: subject, subject, items });

const oab = {
  tag: 'oab-exame-ordem',
  source: 'oab-exame-ordem-2025',
  institution: 'oab',
  badge: 'OAB',
  year: 2025,
  idPrefix: 'oab25',
  reuseByName: true,
  name: 'OAB — Exame de Ordem Unificado (1ª Fase)',
  shortLabel: 'OAB — Exame de Ordem 1ª Fase',
  role: 'Exame da Ordem — 1ª Fase Objetiva',
  sourceLabel: 'Edital Exame de Ordem Unificado (FGV)',
  blocks: [
    {
      name: 'Ética Profissional e Estatuto da OAB',
      questions: 8,
      weight: 1,
      disciplines: [
        d('ÉTICA PROFISSIONAL E ESTATUTO DA ADVOCACIA', [
          'Direitos e prerrogativas do advogado (Arts. 6º e 7º do EAOAB)',
          'Inscrição na OAB, incompatibilidades e impedimentos',
          'Sociedade de advogados, advogado empregado e honorários advocatícios',
          'Infrações e sanções disciplinares',
          'Código de Ética e Disciplina: deveres, sigilo e publicidade profissional',
          'Estrutura, órgãos da OAB e processo disciplinar',
        ]),
      ],
    },
    {
      name: 'Direito Constitucional',
      questions: 6,
      weight: 1,
      disciplines: [
        d('DIREITO CONSTITUCIONAL', [
          'Direitos e garantias fundamentais e remédios constitucionais',
          'Organização do Estado e repartição de competências',
          'Organização dos Poderes: Legislativo, Executivo e Judiciário',
          'Controle de constitucionalidade difuso e concentrado',
          'Processo legislativo e emendas à Constituição',
        ]),
      ],
    },
    {
      name: 'Direito Civil',
      questions: 6,
      weight: 1,
      disciplines: [
        d('DIREITO CIVIL', [
          'Parte Geral: pessoas, bens e negócios jurídicos',
          'Obrigações, adimplemento e responsabilidade civil',
          'Contratos em espécie e teoria geral dos contratos',
          'Direitos reais: posse, propriedade e garantias',
          'Direito de família e direito das sucessões',
        ]),
      ],
    },
    {
      name: 'Direito Processual Civil',
      questions: 6,
      weight: 1,
      disciplines: [
        d('DIREITO PROCESSUAL CIVIL', [
          'Normas fundamentais, jurisdição, competência e partes',
          'Tutelas provisórias: urgência e evidência',
          'Procedimento comum: petição inicial, contestação, provas e sentença',
          'Recursos cíveis, ação rescisória e precedentes',
          'Cumprimento de sentença e processo de execução',
        ]),
      ],
    },
    {
      name: 'Direito Penal',
      questions: 6,
      weight: 1,
      disciplines: [
        d('DIREITO PENAL', [
          'Aplicação da lei penal e teoria geral do crime',
          'Ilicitude, culpabilidade e concurso de pessoas',
          'Penas, concurso de crimes e extinção da punibilidade',
          'Crimes contra a pessoa e contra o patrimônio',
          'Crimes contra a dignidade sexual e contra a Administração Pública',
        ]),
      ],
    },
    {
      name: 'Direito Processual Penal',
      questions: 6,
      weight: 1,
      disciplines: [
        d('DIREITO PROCESSUAL PENAL', [
          'Inquérito policial e ação penal',
          'Competência, provas e nulidades processuais',
          'Prisão em flagrante, preventiva, temporária e medidas cautelares',
          'Procedimento comum, Tribunal do Júri e recursos criminais',
          'Execução penal e juizados especiais criminais',
        ]),
      ],
    },
    {
      name: 'Direito Administrativo',
      questions: 5,
      weight: 1,
      disciplines: [
        d('DIREITO ADMINISTRATIVO', [
          'Princípios, atos administrativos e poderes da Administração',
          'Licitações e contratos administrativos (Lei nº 14.133/2021)',
          'Serviços públicos, concessões e parcerias público-privadas',
          'Agentes públicos, improbidade administrativa e responsabilidade civil do Estado',
          'Intervenção do Estado na propriedade e controle da Administração',
        ]),
      ],
    },
    {
      name: 'Direito do Trabalho',
      questions: 5,
      weight: 1,
      disciplines: [
        d('DIREITO DO TRABALHO', [
          'Relação de emprego, contrato individual de trabalho e alteração contratual',
          'Jornada de trabalho, intervalos, férias e repouso semanal',
          'Remuneração, salário, equiparação salarial e adicionais',
          'Suspensão, interrupção e extinção do contrato de trabalho',
          'Estabilidades, FGTS e direito coletivo do trabalho',
        ]),
      ],
    },
    {
      name: 'Direito Processual do Trabalho',
      questions: 5,
      weight: 1,
      disciplines: [
        d('DIREITO PROCESSUAL DO TRABALHO', [
          'Organização e competência da Justiça do Trabalho',
          'Atos, prazos, audiência trabalhista, provas e revelia',
          'Dissídios individuais: rito ordinário, sumaríssimo e inquérito',
          'Recursos trabalhistas e pressupostos de admissibilidade',
          'Execução trabalhista e embargos de terceiros',
        ]),
      ],
    },
    {
      name: 'Direito Tributário',
      questions: 5,
      weight: 1,
      disciplines: [
        d('DIREITO TRIBUTÁRIO', [
          'Sistema Tributário Nacional, princípios e imunidades tributárias',
          'Espécies tributárias, competência e repartição de receitas',
          'Obrigação tributária, fato gerador e responsabilidade tributária',
          'Crédito tributário: lançamento, suspensão, extinção e exclusão',
          'Impostos em espécie e processo judicial tributário',
        ]),
      ],
    },
    {
      name: 'Direito Empresarial',
      questions: 4,
      weight: 1,
      disciplines: [
        d('DIREITO EMPRESARIAL', [
          'Teoria geral da empresa, empresário e estabelecimento empresarial',
          'Direito societário: sociedade limitada e sociedade anônima',
          'Títulos de crédito e contratos empresariais',
          'Recuperação judicial, extrajudicial e falência (Lei nº 11.101/2005)',
        ]),
      ],
    },
    {
      name: 'Disciplinas Complementares OAB',
      questions: 18,
      weight: 1,
      disciplines: [
        d('DIREITOS HUMANOS', [
          'Teoria geral dos direitos humanos e sistemas de proteção internacional',
          'Pacto de São José da Costa Rica e jurisdição da Corte Interamericana',
        ]),
        d('DIREITO DO CONSUMIDOR', [
          'Relação de consumo, responsabilidade pelo fato e vício do produto ou serviço',
          'Práticas comerciais abusivas, proteção contratual e prescrição no CDC',
        ]),
        d('ESTATUTO DA CRIANÇA E DO ADOLESCENTE', [
          'Direitos fundamentais, guarda, tutela, adoção e medidas socioeducativas',
        ]),
        d('DIREITO AMBIENTAL', [
          'Princípios ambientais, licenciamento, unidades de conservação e responsabilidade ambiental',
        ]),
        d('DIREITO ELEITORAL', [
          'Direitos políticos, elegibilidade, inelegibilidades e propaganda eleitoral',
        ]),
        d('DIREITO INTERNACIONAL', [
          'Tratados internacionais, nacionalidade, condição jurídica do estrangeiro e LINDB',
        ]),
        d('DIREITO PREVIDENCIÁRIO', [
          'Regime Geral de Previdência Social: segurados, carência e benefícios',
        ]),
        d('DIREITO FINANCEIRO', [
          'Orçamento público (PPA, LDO e LOA), receita, despesa e Lei de Responsabilidade Fiscal',
        ]),
        d('FILOSOFIA DO DIREITO', [
          'Jusnaturalismo, positivismo jurídico, pós-positivismo e hermenêutica jurídica',
        ]),
      ],
    },
  ],
  profile: {
    totalQuestions: 80,
    scoringNote:
      'Prova objetiva com 80 questões de múltipla escolha (4 alternativas). É aprovado para a 2ª fase quem obtém ao menos 40 acertos (50%).',
    disciplines: {
      'Ética Profissional e Estatuto da OAB': 8,
      'Direito Constitucional': 6,
      'Direito Civil': 6,
      'Direito Processual Civil': 6,
      'Direito Penal': 6,
      'Direito Processual Penal': 6,
      'Direito Administrativo': 5,
      'Direito do Trabalho': 5,
      'Direito Processual do Trabalho': 5,
      'Direito Tributário': 5,
      'Direito Empresarial': 4,
      'Disciplinas Complementares OAB': 18,
    },
  },
  description:
    'Conteúdo completo da 1ª Fase do Exame de Ordem (FGV): 80 questões distribuídas por disciplina e foco de incidência.',
  cloud: {
    title: 'OAB — Exame de Ordem Unificado (1ª Fase)',
    banca: 'FGV',
    category: 'oab',
    description:
      'Estrutura oficial da 1ª Fase da OAB com 80 questões distribuídas nas 20 disciplinas do Exame de Ordem (Ética, Const., Civil, Penal, Trabalho, Tributário e complementares).',
    publishedAt: '2025-02-01T00:00:00Z',
  },
};

const enem = {
  tag: 'enem-matriz',
  source: 'enem-matriz-2025',
  institution: 'inep',
  badge: 'ENEM',
  year: 2025,
  idPrefix: 'enem25',
  reuseByName: true,
  name: 'ENEM — Matriz Geral de Referência',
  shortLabel: 'ENEM — Matriz de Referência',
  role: 'Exame Nacional do Ensino Médio',
  sourceLabel: 'Matriz de Referência do ENEM (INEP)',
  blocks: [
    {
      name: 'Linguagens, Códigos e suas Tecnologias',
      questions: 45,
      weight: 1,
      disciplines: [
        d('LÍNGUA PORTUGUESA', [
          'Gêneros textuais, interpretação de textos verbais e não verbais',
          'Variação linguística, norma culta e funções da linguagem',
          'Coesão, coerência e argumentação em textos contemporâneos',
          'Literatura brasileira: escolas literárias, modernismo e literatura contemporânea',
          'Redação ENEM: competências 1 a 5, tese e proposta de intervenção',
        ]),
        d('LÍNGUA INGLESA', [
          'Leitura e interpretação de textos em língua estrangeira (Inglês/Espanhol)',
        ]),
      ],
    },
    {
      name: 'Ciências Humanas e suas Tecnologias',
      questions: 45,
      weight: 1,
      disciplines: [
        d('HISTÓRIA E GEOGRAFIA', [
          'Brasil Colônia, Império e República: cidadania, trabalho e movimentos sociais',
          'História Contemporânea: guerras mundiais, Guerra Fria e globalização',
          'Geografia física: clima, relevo, biomas e questões ambientais',
          'Geografia humana e geopolítica: urbanização, agronegócio e blocos econômicos',
        ]),
        d('FILOSOFIA E SOCIOLOGIA', [
          'Teoria do conhecimento, ética, política clássica e contemporânea',
          'Cultura, indústria cultural, trabalho e estratificação social',
        ]),
      ],
    },
    {
      name: 'Ciências da Natureza e suas Tecnologias',
      questions: 45,
      weight: 1,
      disciplines: [
        d('BIOLOGIA', [
          'Ecologia, ciclos biogeoquímicos e impactos ambientais',
          'Citologia, metabolismo energético, genética e evolução',
          'Fisiologia humana, imunologia e saúde pública',
        ]),
        d('FÍSICA', [
          'Mecânica: cinemática, leis de Newton, trabalho e energia',
          'Termologia, óptica, ondulatória e fenômenos acústicos',
          'Eletrodinâmica, circuitos elétricos e consumo de energia',
        ]),
        d('QUÍMICA', [
          'Estequiometria, soluções, termoquímica e cinética química',
          'Equilíbrio químico, pH, eletroquímica e radioatividade',
          'Química orgânica: funções orgânicas, isomeria e polímeros',
        ]),
      ],
    },
    {
      name: 'Matemática e suas Tecnologias',
      questions: 45,
      weight: 1,
      disciplines: [
        d('MATEMÁTICA', [
          'Razão, proporção, regra de três, porcentagem e matemática financeira',
          'Funções afim, quadrática, exponencial e logarítmica',
          'Geometria plana, espacial e trigonometria no triângulo retângulo',
          'Análise combinatória, probabilidade e estatística (média, mediana, desvio)',
        ]),
      ],
    },
  ],
  profile: {
    totalQuestions: 180,
    scoringNote:
      '180 questões objetivas corrigidas pela Teoria de Resposta ao Item (TRI), divididas em 4 áreas de 45 itens, além de Redação dissertativo-argumentativa (até 1.000 pontos).',
    disciplines: {
      'Linguagens, Códigos e suas Tecnologias': 45,
      'Ciências Humanas e suas Tecnologias': 45,
      'Ciências da Natureza e suas Tecnologias': 45,
      'Matemática e suas Tecnologias': 45,
    },
  },
  description:
    'Matriz de Referência do ENEM (INEP): 180 questões divididas igualmente nas 4 áreas do conhecimento mais Redação.',
  cloud: {
    title: 'ENEM — Matriz Geral de Referência',
    banca: 'INEP',
    category: 'enem',
    description:
      'Matriz completa do ENEM (180 questões objetivas em Linguagens, Humanas, Natureza e Matemática + Redação) pronta para planejar sua semana.',
    publishedAt: '2025-02-01T00:00:00Z',
  },
};

oab.label = oab.name;
enem.label = enem.name;

const EXAMS = [oab, enem];
const MAP = {
  'DIREITO DO CONSUMIDOR': 'direito-do-consumidor',
  'ESTATUTO DA CRIANÇA E DO ADOLESCENTE': 'estatuto-da-crianca-e-do-adolescente',
  'DIREITO FINANCEIRO': 'direito-financeiro-e-tributario',
};

const cat = openCatalog();
for (const exam of EXAMS) {
  for (const b of exam.blocks) {
    for (const x of b.disciplines) {
      const targetId = MAP[x.subject];
      if (targetId && cat.data.subjects.some(s => s.id === targetId)) {
        x.subject = targetId;
      }
    }
  }
  console.log(exam.tag, addExam(cat.data, exam));
}

if (process.argv.includes('--register')) {
  cat.save();
  const counts = countsFor(
    cat.data,
    EXAMS.map(e => e.tag)
  );
  console.log('counts:', counts);
  removeBuiltin('oab-exame-ordem');
  removeBuiltin('enem-matriz-2024');
  register(EXAMS, counts);
} else {
  const counts = countsFor(
    cat.data,
    EXAMS.map(e => e.tag)
  );
  console.log('dry counts:', counts);
}
