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
  'Coming next': 'Vem aí',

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
