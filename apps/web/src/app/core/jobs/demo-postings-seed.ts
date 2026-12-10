import { isoDate } from '../calendar/date-label';
import { JobSource, JobWorkMode } from './jobs';
import { JobPosting, SalaryRange, Seniority } from './postings';

const MILLISECONDS_PER_DAY = 86_400_000;

interface SeedPosting {
  readonly id: string;
  readonly title: string;
  readonly company: string;
  readonly source: JobSource;
  readonly workMode: JobWorkMode;
  readonly seniority: Seniority;
  readonly country: string;
  readonly language: string;
  readonly salary?: SalaryRange;
  readonly required: readonly string[];
  readonly desired: readonly string[];
  readonly daysAgo: number;
}

const brl = (min: number, max: number): SalaryRange => ({
  min,
  max,
  currency: 'BRL',
  period: 'month',
});
const usd = (min: number, max: number): SalaryRange => ({
  min,
  max,
  currency: 'USD',
  period: 'year',
});
const eur = (min: number, max: number): SalaryRange => ({
  min,
  max,
  currency: 'EUR',
  period: 'year',
});

/**
 * A market sample for a .NET developer: most postings in Brazil, some abroad, spread over a year so the
 * period filter changes the picture. The Vento Bank job appears twice (LinkedIn and its careers page) to
 * show it counts once.
 */
const SEED_POSTINGS: readonly SeedPosting[] = [
  {
    id: 'demo-li-vento-backend',
    title: 'Desenvolvedor Back-end .NET',
    company: 'Vento Bank',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    salary: brl(9000, 12000),
    required: ['C#', '.NET', 'SQL Server', 'Docker'],
    desired: ['Azure', 'Kubernetes'],
    daysAgo: 2,
  },
  {
    id: 'demo-gh-vento-backend',
    title: 'Desenvolvedor Back-end .NET',
    company: 'Vento Bank',
    source: 'companySite',
    workMode: 'remote',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    required: ['C#', '.NET', 'SQL Server', 'Docker'],
    desired: ['Azure', 'Kubernetes'],
    daysAgo: 3,
  },
  {
    id: 'demo-gupy-faro-pleno',
    title: 'Desenvolvedor C# Pleno',
    company: 'Faro Logística',
    source: 'gupy',
    workMode: 'hybrid',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    salary: brl(8000, 10000),
    required: ['C#', '.NET', 'Entity Framework', 'SQL Server'],
    desired: ['RabbitMQ', 'Docker'],
    daysAgo: 4,
  },
  {
    id: 'demo-li-trilha-senior',
    title: 'Senior .NET Engineer',
    company: 'Trilha Saúde',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'senior',
    country: 'BR',
    language: 'pt',
    salary: brl(14000, 18000),
    required: ['C#', '.NET', 'Azure', 'Docker', 'Microservices'],
    desired: ['Kubernetes', 'English'],
    daysAgo: 6,
  },
  {
    id: 'demo-in-alto-api',
    title: 'Desenvolvedor de APIs .NET',
    company: 'Alto Seguros',
    source: 'indeed',
    workMode: 'onSite',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    required: ['C#', 'REST APIs', 'SQL Server'],
    desired: ['Redis'],
    daysAgo: 8,
  },
  {
    id: 'demo-lv-northwind-backend',
    title: 'Backend Engineer (.NET)',
    company: 'Northwind Cloud',
    source: 'companySite',
    workMode: 'remote',
    seniority: 'senior',
    country: 'US',
    language: 'en',
    salary: usd(110000, 140000),
    required: ['C#', '.NET', 'AWS', 'Docker', 'English'],
    desired: ['Kubernetes', 'Terraform'],
    daysAgo: 9,
  },
  {
    id: 'demo-li-ponte-fullstack',
    title: 'Full Stack .NET + Angular',
    company: 'Ponte Educação',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    salary: brl(10000, 13000),
    required: ['C#', '.NET', 'Angular', 'TypeScript'],
    desired: ['Azure'],
    daysAgo: 11,
  },
  {
    id: 'demo-ab-lisboa-platform',
    title: 'Software Engineer, Platform',
    company: 'Lisboa Pay',
    source: 'companySite',
    workMode: 'remote',
    seniority: 'mid',
    country: 'PT',
    language: 'en',
    salary: eur(45000, 60000),
    required: ['C#', '.NET', 'Azure', 'English'],
    desired: ['Kubernetes', 'Microservices'],
    daysAgo: 13,
  },
  {
    id: 'demo-gd-cerrado-dotnet',
    title: 'Analista Desenvolvedor .NET',
    company: 'Cerrado Agro',
    source: 'glassdoor',
    workMode: 'hybrid',
    seniority: 'junior',
    country: 'BR',
    language: 'pt',
    salary: brl(5000, 6500),
    required: ['C#', '.NET', 'SQL Server', 'Git'],
    desired: ['Docker'],
    daysAgo: 15,
  },
  {
    id: 'demo-li-maple-senior',
    title: 'Senior Software Developer (C#)',
    company: 'Maple Freight',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'senior',
    country: 'CA',
    language: 'en',
    salary: usd(95000, 120000),
    required: ['C#', '.NET', 'Azure', 'Microservices', 'English'],
    desired: ['Kafka'],
    daysAgo: 18,
  },
  {
    id: 'demo-gupy-rio-backend',
    title: 'Pessoa Desenvolvedora Back-end',
    company: 'Rio Varejo',
    source: 'gupy',
    workMode: 'onSite',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    required: ['C#', '.NET', 'RabbitMQ', 'SQL Server'],
    desired: ['Docker', 'Redis'],
    daysAgo: 22,
  },
  {
    id: 'demo-li-delta-lead',
    title: 'Tech Lead .NET',
    company: 'Delta Fintech',
    source: 'linkedIn',
    workMode: 'hybrid',
    seniority: 'lead',
    country: 'BR',
    language: 'pt',
    salary: brl(20000, 25000),
    required: ['C#', '.NET', 'Azure', 'Microservices', 'Kubernetes'],
    desired: ['Terraform', 'English'],
    daysAgo: 27,
  },
  {
    id: 'demo-ot-berlin-backend',
    title: 'Backend Developer (.NET)',
    company: 'Spree Mobility',
    source: 'other',
    workMode: 'remote',
    seniority: 'senior',
    country: 'DE',
    language: 'en',
    salary: eur(65000, 80000),
    required: ['C#', '.NET', 'Kubernetes', 'English'],
    desired: ['Kafka', 'Terraform'],
    daysAgo: 34,
  },
  {
    id: 'demo-li-sertao-dev',
    title: 'Desenvolvedor .NET Pleno',
    company: 'Sertão Energia',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    salary: brl(9500, 11500),
    required: ['C#', '.NET', 'Docker', 'Azure'],
    desired: ['Kubernetes'],
    daysAgo: 41,
  },
  {
    id: 'demo-in-litoral-api',
    title: 'Desenvolvedor C#',
    company: 'Litoral Telecom',
    source: 'indeed',
    workMode: 'hybrid',
    seniority: 'junior',
    country: 'BR',
    language: 'pt',
    required: ['C#', 'SQL Server', 'Git'],
    desired: ['REST APIs'],
    daysAgo: 52,
  },
  {
    id: 'demo-gh-harbor-engineer',
    title: 'Software Engineer II (.NET)',
    company: 'Harbor Health',
    source: 'companySite',
    workMode: 'remote',
    seniority: 'mid',
    country: 'US',
    language: 'en',
    salary: usd(100000, 125000),
    required: ['C#', '.NET', 'AWS', 'English'],
    desired: ['Docker', 'Terraform'],
    daysAgo: 63,
  },
  {
    id: 'demo-li-mata-backend',
    title: 'Back-end Developer',
    company: 'Mata Atlântica Tech',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    required: ['C#', '.NET', 'Docker', 'RabbitMQ'],
    desired: ['Azure'],
    daysAgo: 77,
  },
  {
    id: 'demo-gupy-norte-senior',
    title: 'Desenvolvedor .NET Sênior',
    company: 'Norte Bank',
    source: 'gupy',
    workMode: 'hybrid',
    seniority: 'senior',
    country: 'BR',
    language: 'pt',
    salary: brl(15000, 19000),
    required: ['C#', '.NET', 'Microservices', 'Kafka'],
    desired: ['Kubernetes'],
    daysAgo: 88,
  },
  {
    id: 'demo-li-pampa-dotnet',
    title: 'Desenvolvedor .NET',
    company: 'Pampa Seguros',
    source: 'linkedIn',
    workMode: 'onSite',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    required: ['C#', '.NET', 'SQL Server', 'Entity Framework'],
    desired: [],
    daysAgo: 120,
  },
  {
    id: 'demo-gd-dublin-backend',
    title: 'Backend Engineer',
    company: 'Liffey Analytics',
    source: 'glassdoor',
    workMode: 'hybrid',
    seniority: 'senior',
    country: 'IE',
    language: 'en',
    salary: eur(70000, 85000),
    required: ['C#', '.NET', 'Azure', 'English'],
    desired: ['Kubernetes'],
    daysAgo: 160,
  },
  {
    id: 'demo-li-serra-junior',
    title: 'Desenvolvedor .NET Júnior',
    company: 'Serra Sistemas',
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'junior',
    country: 'BR',
    language: 'pt',
    salary: brl(4000, 5500),
    required: ['C#', '.NET', 'Git'],
    desired: ['SQL Server'],
    daysAgo: 210,
  },
];

function toPosting(seed: SeedPosting, now: Date): JobPosting {
  const { required, desired, daysAgo, ...rest } = seed;
  const seen = new Date(now.getTime() - daysAgo * MILLISECONDS_PER_DAY);
  return {
    ...rest,
    summary: '',
    requirements: [
      ...required.map((name) => ({ name, level: 'required' as const })),
      ...desired.map((name) => ({ name, level: 'desired' as const })),
    ],
    seenOn: isoDate(seen),
    duplicateKey: `${fold(seed.company)}|${fold(seed.title)}`,
    createdAt: seen.toISOString(),
    updatedAt: seen.toISOString(),
  };
}

/** The API's duplicate key: lower case, no accents, punctuation turned into single spaces. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{Nd}]+/gu, ' ')
    .trim();
}

/**
 * The demo's market sample, with every day counted back from `now` so the data always looks recent.
 * @example seedPostings(new Date()).length // 21
 */
export function seedPostings(now: Date): readonly JobPosting[] {
  return SEED_POSTINGS.map((seed) => toPosting(seed, now));
}
