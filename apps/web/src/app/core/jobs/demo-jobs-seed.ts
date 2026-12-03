import { isoDate } from '../calendar/date-label';
import { JobApplication, JobSource, JobStatus, JobWorkMode, OwnedSkill, skillKey } from './jobs';

const MILLISECONDS_PER_DAY = 86_400_000;

interface SeedChange {
  readonly status: JobStatus;
  readonly daysAgo: number;
}

interface SeedJob {
  readonly id: string;
  readonly title: string;
  readonly company: string;
  readonly source: JobSource;
  readonly workMode: JobWorkMode;
  readonly url?: string;
  readonly notes: string;
  readonly required: readonly string[];
  readonly desired: readonly string[];
  /** Oldest first; the last entry is the current status. */
  readonly history: readonly SeedChange[];
}

/** Skills the demo user already has; every other skill the jobs ask for is a gap to study. */
export const SEED_OWNED_SKILLS: readonly string[] = [
  'C#',
  '.NET',
  'SQL Server',
  'Git',
  'REST APIs',
  'Entity Framework',
  'Scrum',
];

const SEED_JOBS: readonly SeedJob[] = [
  {
    id: 'demo-job-kora-backend',
    title: 'Back-end Developer (.NET)',
    company: 'Kora Systems',
    source: 'referral',
    workMode: 'hybrid',
    url: 'https://jobs.example.com/kora-systems/backend',
    notes: 'Referred by a former teammate. Offer arrived after the technical interview.',
    required: ['C#', '.NET', 'SQL Server', 'Docker'],
    desired: ['Azure', 'Unit testing'],
    history: [
      { status: 'applied', daysAgo: 26 },
      { status: 'inReview', daysAgo: 20 },
      { status: 'interview', daysAgo: 12 },
      { status: 'offer', daysAgo: 3 },
    ],
  },
  {
    id: 'demo-job-quanta-junior',
    title: 'Junior Software Engineer',
    company: 'Quanta Labs',
    source: 'linkedIn',
    workMode: 'remote',
    url: 'https://jobs.example.com/quanta-labs/junior-engineer',
    notes: 'Second interview with the engineering manager next week.',
    required: ['C#', 'Git', 'English'],
    desired: ['Docker', 'Unit testing'],
    history: [
      { status: 'saved', daysAgo: 14 },
      { status: 'applied', daysAgo: 13 },
      { status: 'inReview', daysAgo: 8 },
      { status: 'interview', daysAgo: 2 },
    ],
  },
  {
    id: 'demo-job-nimbus-dotnet',
    title: '.NET Developer',
    company: 'Nimbus Tech',
    source: 'linkedIn',
    workMode: 'remote',
    notes: '',
    required: ['.NET', 'C#', 'Docker', 'Azure', 'REST APIs'],
    desired: ['Kubernetes'],
    history: [
      { status: 'saved', daysAgo: 12 },
      { status: 'applied', daysAgo: 10 },
    ],
  },
  {
    id: 'demo-job-orbita-backend',
    title: 'C# Back-end Developer',
    company: 'Órbita Pagamentos',
    source: 'gupy',
    workMode: 'hybrid',
    url: 'https://jobs.example.com/orbita-pagamentos/backend',
    notes: 'Payments team. Asked for a short take-home test.',
    required: ['C#', '.NET', 'SQL Server', 'Entity Framework'],
    desired: ['Docker', 'Unit testing', 'English'],
    history: [
      { status: 'applied', daysAgo: 15 },
      { status: 'inReview', daysAgo: 9 },
    ],
  },
  {
    id: 'demo-job-lumen-fullstack',
    title: 'Full Stack .NET + React',
    company: 'Lúmen Saúde',
    source: 'linkedIn',
    workMode: 'remote',
    notes: 'Rejected after the interview: they wanted more React experience.',
    required: ['C#', '.NET', 'React', 'TypeScript', 'SQL Server'],
    desired: ['Docker', 'English'],
    history: [
      { status: 'saved', daysAgo: 18 },
      { status: 'applied', daysAgo: 17 },
      { status: 'inReview', daysAgo: 12 },
      { status: 'interview', daysAgo: 8 },
      { status: 'rejected', daysAgo: 5 },
    ],
  },
  {
    id: 'demo-job-vetor-internship',
    title: 'Development Internship',
    company: 'Vetor Logística',
    source: 'gupy',
    workMode: 'onSite',
    notes: '',
    required: ['C#', 'Git', 'English'],
    desired: ['SQL Server', 'Scrum'],
    history: [
      { status: 'applied', daysAgo: 28 },
      { status: 'rejected', daysAgo: 21 },
    ],
  },
  {
    id: 'demo-job-altomar-junior',
    title: 'Junior C# Developer',
    company: 'Alto Mar Seguros',
    source: 'indeed',
    workMode: 'hybrid',
    url: 'https://jobs.example.com/alto-mar-seguros/junior-csharp',
    notes: '',
    required: ['C#', '.NET', 'SQL Server', 'Git'],
    desired: ['Docker', 'Azure'],
    history: [
      { status: 'saved', daysAgo: 20 },
      { status: 'applied', daysAgo: 18 },
      { status: 'inReview', daysAgo: 11 },
    ],
  },
  {
    id: 'demo-job-faro-midlevel',
    title: 'Mid-level .NET Developer',
    company: 'Faro Analytics',
    source: 'linkedIn',
    workMode: 'remote',
    notes: 'A stretch role; the cloud requirements are the gap.',
    required: ['C#', '.NET', 'Azure', 'Docker', 'Unit testing', 'English'],
    desired: ['Kubernetes', 'AWS'],
    history: [
      { status: 'applied', daysAgo: 22 },
      { status: 'inReview', daysAgo: 16 },
      { status: 'interview', daysAgo: 6 },
    ],
  },
  {
    id: 'demo-job-praia-analyst',
    title: 'Systems Analyst',
    company: 'Praia Varejo',
    source: 'companySite',
    workMode: 'onSite',
    notes: '',
    required: ['SQL Server', 'Scrum', 'English'],
    desired: ['Git'],
    history: [{ status: 'applied', daysAgo: 7 }],
  },
  {
    id: 'demo-job-ponte-fullstack',
    title: 'Junior Full Stack Developer',
    company: 'Ponte Digital',
    source: 'linkedIn',
    workMode: 'remote',
    url: 'https://jobs.example.com/ponte-digital/junior-fullstack',
    notes: 'Apply this week.',
    required: ['C#', 'React', 'TypeScript', 'Git'],
    desired: ['Docker', 'REST APIs'],
    history: [{ status: 'saved', daysAgo: 5 }],
  },
  {
    id: 'demo-job-cais-api',
    title: 'API Developer',
    company: 'Cais Educação',
    source: 'gupy',
    workMode: 'remote',
    notes: '',
    required: ['C#', '.NET', 'REST APIs', 'Docker'],
    desired: ['Azure', 'Unit testing'],
    history: [{ status: 'applied', daysAgo: 8 }],
  },
  {
    id: 'demo-job-brisa-junior',
    title: 'Junior C# Programmer',
    company: 'Brisa Fintech',
    source: 'indeed',
    workMode: 'remote',
    notes: '',
    required: ['C#', 'SQL Server', 'Git', 'English'],
    desired: ['Docker', 'Entity Framework'],
    history: [
      { status: 'applied', daysAgo: 9 },
      { status: 'inReview', daysAgo: 4 },
    ],
  },
  {
    id: 'demo-job-selo-junior',
    title: 'Junior .NET Developer',
    company: 'Selo Jurídico',
    source: 'companySite',
    workMode: 'hybrid',
    url: 'https://jobs.example.com/selo-juridico/junior-dotnet',
    notes: 'Declined after review: they chose someone with a degree in progress.',
    required: ['C#', '.NET', 'Entity Framework', 'Unit testing'],
    desired: ['Docker', 'AWS', 'Azure'],
    history: [
      { status: 'applied', daysAgo: 25 },
      { status: 'inReview', daysAgo: 19 },
      { status: 'rejected', daysAgo: 14 },
    ],
  },
  {
    id: 'demo-job-rota-backend',
    title: 'Back-end Developer',
    company: 'Rota Mobilidade',
    source: 'glassdoor',
    workMode: 'onSite',
    notes: '',
    required: ['C#', '.NET', 'SQL Server', 'Docker', 'REST APIs'],
    desired: ['Unit testing', 'English', 'Azure'],
    history: [{ status: 'applied', daysAgo: 5 }],
  },
];

function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * MILLISECONDS_PER_DAY);
}

function toJob(seed: SeedJob, now: Date): JobApplication {
  const { required, desired, history, ...details } = seed;
  const first = history[0];
  const last = history[history.length - 1];
  return {
    ...details,
    requirements: [
      ...required.map((name) => ({ name, level: 'required' as const })),
      ...desired.map((name) => ({ name, level: 'desired' as const })),
    ],
    status: last.status,
    statusChanges: history.map((change) => ({
      status: change.status,
      on: isoDate(daysBefore(now, change.daysAgo)),
    })),
    createdAt: daysBefore(now, first.daysAgo).toISOString(),
    updatedAt: daysBefore(now, last.daysAgo).toISOString(),
  };
}

/**
 * The demo's jobs, with every day counted back from `now` so the data always looks recent.
 * @example seedJobs(new Date()).length // 14
 */
export function seedJobs(now: Date): readonly JobApplication[] {
  return SEED_JOBS.map((seed) => toJob(seed, now));
}

/**
 * The skills the demo user already has.
 * @example seedOwnedSkills()[0] // { name: 'C#', key: 'c#' }
 */
export function seedOwnedSkills(): readonly OwnedSkill[] {
  return SEED_OWNED_SKILLS.map((name) => ({ name, key: skillKey(name) }));
}
