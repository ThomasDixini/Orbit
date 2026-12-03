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

  '{sent} sent · {saved} saved to apply': '{sent} enviadas · {saved} salvas para aplicar',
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
