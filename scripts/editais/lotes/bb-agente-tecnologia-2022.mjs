// BB 2022 (Cesgranrio), Escriturário — Agente de Tecnologia. Itens escritos à mão a partir do Anexo do edital
// (o PDF quebra palavras); onde o nome bate com um tópico já existente na matéria, o tópico é reaproveitado.
import { openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

const PT = [
  'Interpretação e compreensão de textos',
  'Ortografia',
  'Classes de palavras',
  'Crase',
  'Sintaxe da oração e do período',
  'Pontuação',
  'Concordância verbal',
  'Concordância nominal',
  'Regência verbal',
  'Regência nominal',
  'Colocação pronominal',
];
const EN = ['Vocabulário', 'Gramática aplicada à leitura', 'Compreensão de textos'];
const MAT = [
  'Números inteiros, racionais e reais',
  'Problemas de contagem',
  'Sistema de medidas',
  'Razão e proporção',
  'Regra de três simples',
  'Regra de três composta',
  'Porcentagem',
  'Lógica proposicional',
  'Conjuntos',
  'Relações e funções',
  'Função polinomial',
  'Função exponencial',
  'Função logarítmica',
  'Matrizes',
  'Determinantes',
  'Sistemas lineares',
  'Sequências',
  'Progressão Aritmética',
  'Progressão Geométrica',
];
const ATU = [
  'Bancos na era digital',
  'Internet Banking',
  'Mobile Banking',
  'Open Banking',
  'Fintechs',
  'Startups',
  'Big Techs',
  'Shadow Banking',
  'Blockchain',
  'Bitcoin',
  'Criptomoedas e criptoativos',
  'Marketplace',
  'Correspondentes bancários',
  'Arranjos de pagamento',
  'PIX',
  'Transformação digital no sistema financeiro',
];
const EST = [
  'Tabelas',
  'Gráficos',
  'Média aritmética',
  'Moda',
  'Mediana',
  'Amplitude',
  'Variância',
  'Desvio padrão',
  'Coeficiente de variação',
  'Distribuição de probabilidade e variáveis aleatórias',
  'Teorema de Bayes',
  'Probabilidade condicional',
  'População e amostra',
  'Covariância e correlação linear simples',
  'Distribuição binomial',
  'Distribuição normal',
  'Amostragem e inferência estatística',
];
const BANC = [
  'Estrutura do Sistema Financeiro Nacional',
  'Órgãos normativos',
  'Entidades supervisoras',
  'Mercado monetário',
  'Mercado de crédito',
  'Mercado de capitais',
  'Mercado cambial',
  'Política monetária convencional',
  'Política monetária não convencional',
  'SELIC',
  'Operações compromissadas',
  'Depósitos remunerados',
  'Orçamento público',
  'Títulos públicos',
  'Dívida pública',
  'Regimes e taxas de câmbio',
  'Mercado interbancário',
  'Tesouraria bancária',
  'Varejo bancário',
  'Recuperação de crédito',
  'Curva de juros',
  'Juros nominais e reais',
];
const PROD = [
  'Cartão de crédito',
  'Cartão de débito',
  'Crédito Direto ao Consumidor',
  'Crédito rural',
  'Conta poupança',
  'Capitalização',
  'Previdência privada',
  'Consórcios',
  'Investimentos',
  'Seguros',
  'Aval',
  'Fiança',
  'Penhor',
  'Alienação fiduciária',
  'Hipoteca',
  'Garantias bancárias',
];
const COMP = [
  'Prevenção à lavagem de dinheiro',
  'Lei nº 9.613/1998',
  'Circular BCB nº 3.978',
  'Carta Circular BCB nº 4.001',
  'Autorregulação bancária (SARB)',
  'Sigilo bancário',
  'LC nº 105/2001',
  'LGPD',
  'Lei Anticorrupção',
  'Decreto nº 11.129/2022',
  'Segurança cibernética',
  'Ética profissional',
  'Ética empresarial',
];
const BB = [
  'Código de Ética do Banco do Brasil',
  'Responsabilidade socioambiental',
  'ASG: economia sustentável, financiamentos e mercado PJ',
];
const TI = [
  'Aprendizagem de máquina: fundamentos',
  'Algoritmos de aprendizado supervisionado e não supervisionado',
  'Processamento de linguagem natural',
  'Bancos de dados NoSQL: grafos, colunas, chave-valor e documentos',
  'MongoDB',
  'Linguagem SQL',
  'Conceitos de banco de dados e SGBD',
  'Data Warehouse e modelagem multidimensional',
  'Modelagem conceitual: entidade-relacionamento',
  'Modelo relacional e normalização',
  'PostgreSQL',
  'Big data: fundamentos',
  'Preparação e apresentação de dados',
  'Desenvolvimento mobile: Java/Kotlin e Swift',
  'React Native',
  'Android e iOS',
  'Busca sequencial e busca binária',
  'Métodos de ordenação: bolha, seleção e inserção',
  'Listas encadeadas, pilhas e filas',
  'Árvores binárias',
  'Ansible',
  'Java SE e EE',
  'TypeScript',
  'Python para IA, ML e analytics (Pandas, NumPy, SciPy, Matplotlib, Scikit-learn)',
];

const d = (subject, items) => ({ name: subject, subject, items });
const exam = {
  tag: 'bb-agente-tecnologia',
  source: 'bb-agente-tecnologia-2022',
  institution: 'bb',
  badge: 'BB',
  year: 2022,
  idPrefix: 'bb22',
  reuseByName: true,
  name: 'Banco do Brasil — Agente de Tecnologia',
  shortLabel: 'BB — Agente de Tecnologia',
  role: 'Escriturário — Agente de Tecnologia',
  sourceLabel: 'Edital BB nº 1/2022 (Cesgranrio)',
  blocks: [
    {
      name: 'Língua Portuguesa',
      questions: 10,
      weight: 1.5,
      disciplines: [d('LÍNGUA PORTUGUESA', PT)],
    },
    { name: 'Língua Inglesa', questions: 5, weight: 1, disciplines: [d('LÍNGUA INGLESA', EN)] },
    { name: 'Matemática', questions: 5, weight: 1.5, disciplines: [d('MATEMÁTICA', MAT)] },
    {
      name: 'Atualidades do Mercado Financeiro',
      questions: 5,
      weight: 1,
      disciplines: [
        {
          name: 'ATUALIDADES DO MERCADO FINANCEIRO',
          subject: 'MERCADO FINANCEIRO E TRANSFORMAÇÃO DIGITAL',
          items: ATU,
        },
      ],
    },
    {
      name: 'Probabilidade e Estatística',
      questions: 5,
      weight: 1.5,
      disciplines: [d('PROBABILIDADE E ESTATÍSTICA', EST)],
    },
    {
      name: 'Conhecimentos Bancários',
      questions: 5,
      weight: 1.5,
      disciplines: [
        d('CONHECIMENTOS BANCÁRIOS', BANC),
        d('PRODUTOS E SERVIÇOS BANCÁRIOS', PROD),
        d('COMPLIANCE, ÉTICA E LEGISLAÇÃO BANCÁRIA', COMP),
        d('BANCO DO BRASIL ESPECÍFICOS', BB),
      ],
    },
    {
      name: 'Tecnologia da Informação',
      questions: 35,
      weight: 1.5,
      disciplines: [d('DESENVOLVIMENTO DE SISTEMAS E DADOS', TI)],
    },
  ],
  profile: {
    totalQuestions: 70,
    scoringNote:
      'Questões de múltipla escolha com pesos diferentes (1,0 ou 1,5 ponto), somando 100 pontos; a redação vale mais 100 pontos.',
    disciplines: {
      'Língua Portuguesa': 10,
      'Língua Inglesa': 5,
      Matemática: 5,
      'Atualidades do Mercado Financeiro': 5,
      'Probabilidade e Estatística': 5,
      'Conhecimentos Bancários': 5,
      'Tecnologia da Informação': 35,
    },
    weights: {
      'Língua Portuguesa': 1.5,
      'Língua Inglesa': 1,
      Matemática: 1.5,
      'Atualidades do Mercado Financeiro': 1,
      'Probabilidade e Estatística': 1.5,
      'Conhecimentos Bancários': 1.5,
      'Tecnologia da Informação': 1.5,
    },
  },
  description:
    'Conteúdo do edital BB nº 1/2022 (Cesgranrio): 70 questões, 35 delas de Tecnologia da Informação, e redação.',
  cloud: {
    title: 'Banco do Brasil — Agente de Tecnologia',
    banca: 'Cesgranrio',
    category: 'bancario',
    description:
      'Edital BB nº 1/2022 (Cesgranrio). 70 questões: básicas, estatística, conhecimentos bancários e 35 de TI (dados, ML, mobile, programação).',
    publishedAt: '2022-12-23T00:00:00Z',
  },
};
exam.label = exam.name;

// Matérias que o gerador ainda não conhece pelo nome: aponta para as ids existentes.
const MAP = {
  'MERCADO FINANCEIRO E TRANSFORMAÇÃO DIGITAL': 'mercado-financeiro-e-transformacao-digital',
  'CONHECIMENTOS BANCÁRIOS': 'conhecimentos-bancarios',
  'PRODUTOS E SERVIÇOS BANCÁRIOS': 'produtos-e-servicos-bancarios',
  'COMPLIANCE, ÉTICA E LEGISLAÇÃO BANCÁRIA': 'compliance-etica-e-legislacao-bancaria',
  'BANCO DO BRASIL ESPECÍFICOS': 'banco-do-brasil-especificos',
};
const cat = openCatalog();
for (const b of exam.blocks)
  for (const x of b.disciplines)
    if (MAP[x.subject]) {
      const s = cat.data.subjects.find(s => s.id === MAP[x.subject]);
      if (!s) throw new Error(`matéria ausente ${MAP[x.subject]}`);
      x.subject = s.id; // subjectFor cai no slug, que é a própria id
    }
console.log(addExam(cat.data, exam));
cat.save();
const counts = countsFor(cat.data, [exam.tag]);
console.log(counts);
if (process.argv.includes('--register')) register([exam], counts);
