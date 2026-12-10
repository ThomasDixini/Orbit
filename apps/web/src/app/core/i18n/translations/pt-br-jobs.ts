/**
 * Brazilian Portuguese for the Job Search module, keyed by the English text. Route titles
 * (`'Dashboard · Job Search'`) are translated part by part through `'{a} · {b}'`.
 *
 * A key holds one translation for the whole app, so the job status is "Submitted" and the source
 * "Other site": "Applied" and "Other" already mean "Aplicado" and "Outros" elsewhere.
 */
export const PT_BR_JOBS: Readonly<Record<string, string>> = {
  // Module and sections
  'Job Search': 'Vagas',
  'Track the jobs you apply to and the skills the market asks for.':
    'Acompanhe as vagas a que você se candidata e as skills que o mercado pede.',
  Dashboard: 'Painel',
  Applications: 'Candidaturas',
  Skills: 'Skills',

  // Applications page
  'New job': 'Nova vaga',
  'Edit job': 'Editar vaga',
  'Could not load the jobs.': 'Não foi possível carregar as vagas.',
  'Could not save the job.': 'Não foi possível salvar a vaga.',
  'No jobs yet. Add the first job you are applying to.':
    'Nenhuma vaga ainda. Adicione a primeira vaga a que você está se candidatando.',

  '1 sent': '1 enviada',
  '{count} sent': '{count} enviadas',
  'Could not update the job.': 'Não foi possível atualizar a vaga.',
  'No job matches these filters.': 'Nenhuma vaga corresponde a esses filtros.',
  'Search jobs': 'Buscar vaga',
  'View mode': 'Visualização',
  Board: 'Quadro',
  List: 'Lista',
  'Filter jobs by site': 'Filtrar vagas por site',
  'All sites': 'Todos os sites',
  'You meet {met} of {total}': 'Você atende {met} de {total}',
  Job: 'Vaga',
  Status: 'Status',
  Match: 'Compatibilidade',
  'Last move': 'Última mudança',

  // Job detail
  'You have this skill': 'Você tem esta skill',
  'Undo last move': 'Desfazer última mudança',
  'Delete this job and its history?': 'Excluir esta vaga e o histórico dela?',

  // Job form
  'Job title': 'Título da vaga',
  Company: 'Empresa',
  Source: 'Origem',
  'Work mode': 'Modalidade',
  'Initial status': 'Status inicial',
  'Happened on': 'Aconteceu em',
  'Link (optional)': 'Link (opcional)',
  'Notes (optional)': 'Notas (opcional)',
  Requirements: 'Requisitos',
  Skill: 'Skill',
  Level: 'Nível',
  'Add skill': 'Adicionar skill',
  'Remove {name}': 'Remover {name}',
  'E.g. C#': 'Ex.: C#',

  // Dashboard
  'Your search in numbers': 'Sua busca em números',
  'Since {date}': 'Desde {date}',
  '1 job mapped': '1 vaga mapeada',
  '{count} jobs mapped': '{count} vagas mapeadas',
  'Applications sent': 'Candidaturas enviadas',
  '1 saved to apply': '1 salva para aplicar',
  '{count} saved to apply': '{count} salvas para aplicar',
  'In review or interview': 'Em análise ou entrevista',
  'Response rate': 'Taxa de resposta',
  '{responded} of 1 responded': '{responded} de 1 respondeu',
  '{responded} of {applied} responded': '{responded} de {applied} responderam',
  Interviews: 'Entrevistas',
  '{rate} of applications': '{rate} das candidaturas',
  'Application funnel': 'Funil das candidaturas',
  Sent: 'Aplicadas',
  Responded: 'Responderam',
  'Reached interview': 'Chegaram à entrevista',
  '{source} is the site with most answers so far: {rate} of the applications sent there.':
    '{source} é o site com mais respostas até agora: {rate} das candidaturas enviadas por lá.',
  'Most requested skills': 'Skills mais pedidas',
  'Full analysis': 'Análise completa',
  '% of jobs asking for the skill': '% das vagas que pedem a skill',
  'You have': 'Você tem',
  'Not yet': 'Ainda não',
  "What shows up most and you don't have yet": 'O que mais aparece e você ainda não tem',
  '{skill} · 1 job': '{skill} · 1 vaga',
  '{skill} · {count} jobs': '{skill} · {count} vagas',
  'Turn into study goals in Routines': 'Virar metas de estudo em Rotinas',
  'Study {skill}': 'Estudar {skill}',
  'Asked by {count} of the jobs you mapped.': 'Pedida em {count} das vagas que você mapeou.',
  'Study goals created in Routines → Notes.': 'Metas de estudo criadas em Rotinas → Notas.',
  'Where the jobs come from': 'De onde vêm as vagas',
  Site: 'Site',
  Jobs: 'Vagas',
  'Recent moves': 'Movimentações recentes',
  Offers: 'Ofertas',

  // Skills page
  'What the market is asking for': 'O que o mercado está pedindo',
  'The requirements of all the jobs you mapped, added up. Mark the skills you already have to see your coverage and what to study first.':
    'Os requisitos de todas as vagas que você mapeou, somados. Marque as skills que você já tem para ver sua cobertura e o que estudar primeiro.',
  'The requirements of the jobs the OpenBot scout saw on the market, each job counted once even when posted on two sites. Mark the skills you already have to see your coverage and what to study first.':
    'Os requisitos das vagas que o scout do OpenBot viu no mercado, cada vaga contada uma vez mesmo quando publicada em dois sites. Marque as skills que você já tem para ver sua cobertura e o que estudar primeiro.',
  'Which jobs to add up': 'Quais vagas somar',
  'My jobs': 'Minhas vagas',
  Market: 'Mercado',
  'Period seen on the market': 'Período visto no mercado',
  'Last {count} days': 'Últimos {count} dias',
  'Where the jobs hire': 'Onde as vagas contratam',
  Everywhere: 'Todos os lugares',
  Brazil: 'Brasil',
  Abroad: 'Exterior',
  'Could not load the market.': 'Não foi possível carregar o mercado.',
  'No job seen on the market in this period. The OpenBot scout records here the jobs it finds.':
    'Nenhuma vaga vista no mercado neste período. O scout do OpenBot registra aqui as vagas que encontra.',
  'Based on 1 job seen on the market.': 'Com base em 1 vaga vista no mercado.',
  'Based on {count} jobs seen on the market.': 'Com base em {count} vagas vistas no mercado.',
  'Which jobs to consider': 'Quais vagas considerar',
  'All jobs': 'Todas as vagas',
  'Only where I advanced': 'Só onde avancei',
  'Your coverage': 'Sua cobertura',
  'Your average coverage': 'Sua cobertura média',
  'of the required skills, per job': 'dos requisitos obrigatórios, por vaga',
  'Jobs you meet 100%': 'Vagas que você atende 100%',
  'of 1 job considered': 'de 1 vaga considerada',
  'of {count} jobs considered': 'de {count} vagas consideradas',
  'Distinct skills asked': 'Skills diferentes pedidas',
  'you have 1 of them': 'você tem 1 delas',
  'you have {count} of them': 'você tem {count} delas',
  'Biggest gap': 'Maior lacuna',
  'asked in {jobs} of 1 job': 'pedida em {jobs} de 1 vaga',
  'asked in {jobs} of {total} jobs': 'pedida em {jobs} de {total} vagas',
  'You have every skill asked': 'Você tem todas as skills pedidas',
  'Skill ranking': 'Ranking de skills',
  'Jobs asking': 'Vagas que pedem',
  '% of jobs': '% vagas',
  'You have it?': 'Você tem?',
  'Required in {required} · desired in {desired}':
    'Obrigatória em {required} · desejável em {desired}',
  'I have it': 'Tenho',
  "I don't have it": 'Não tenho',
  'Could not update your skills.': 'Não foi possível atualizar suas skills.',
  'Study priorities': 'Prioridades para estudar',
  'Skills you do not have yet, ordered by their weight in the jobs (required counts more than desired).':
    'Skills que você ainda não tem, ordenadas pelo peso nas vagas (obrigatória vale mais que desejável).',
  'In 1 job · required in {required}': 'Em 1 vaga · obrigatória em {required}',
  'In {count} jobs · required in {required}': 'Em {count} vagas · obrigatória em {required}',
  'Create study goals in Routines': 'Criar metas de estudo em Rotinas',
  'You have every skill the jobs ask for.': 'Você tem todas as skills que as vagas pedem.',
  'Skills that go together': 'Skills que andam juntas',
  'Pairs that show up most in the same job.': 'Pares que mais aparecem na mesma vaga.',
  '1 job': '1 vaga',
  '{count} jobs': '{count} vagas',

  // Sources
  LinkedIn: 'LinkedIn',
  Gupy: 'Gupy',
  Indeed: 'Indeed',
  Glassdoor: 'Glassdoor',
  Referral: 'Indicação',
  'Company site': 'Site da empresa',
  'Other site': 'Outro',

  // Work modes
  Remote: 'Remoto',
  Hybrid: 'Híbrido',
  'On-site': 'Presencial',

  // Statuses
  Saved: 'Salva',
  Submitted: 'Aplicada',
  'In review': 'Em análise',
  Interview: 'Entrevista',
  Offer: 'Oferta',
  Rejected: 'Recusada',

  // Requirement levels
  Required: 'Obrigatória',
  Desired: 'Desejável',
};
