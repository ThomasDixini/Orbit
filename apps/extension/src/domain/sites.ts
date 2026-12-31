/** A site outside LinkedIn whose application form the extension knows. */
export type SiteName = 'InHire' | 'Gupy' | 'Greenhouse' | 'Lever' | 'Ashby';

const HOSTS: Readonly<Record<SiteName, RegExp>> = {
  InHire: /(^|\.)inhire\.app$/,
  Gupy: /(^|\.)gupy\.io$/,
  Greenhouse: /^(job-boards|boards)(\.eu)?\.greenhouse\.io$/,
  Lever: /^jobs(\.eu)?\.lever\.co$/,
  Ashby: /^jobs\.ashbyhq\.com$/,
};
const TRACKING =
  /^(utm_.*|ref|src|source|trk|trackingid|gh_src|jobboardsource|lever-source|lever-origin)$/i;
// The form of a job has an address of its own on some sites, below the address of the job.
const FORM_PATH = /\/(apply|application)$/;

/**
 * The site a job's address belongs to, or undefined when the extension does not know its form.
 * @example siteOf('https://acme.inhire.app/vagas/1') // 'InHire'
 */
export function siteOf(address: string): SiteName | undefined {
  const host = hostOf(address);
  const names = Object.keys(HOSTS) as SiteName[];
  return names.find((name) => HOSTS[name].test(host));
}

/**
 * The number of the LinkedIn job an address leads to, or undefined when it leads elsewhere.
 * @example linkedInJobId('https://www.linkedin.com/jobs/view/dev-net-at-acme-7?trk=x') // '7'
 */
export function linkedInJobId(address: string): string | undefined {
  if (!/(^|\.)linkedin\.com$/.test(hostOf(address))) return undefined;
  return /\/jobs\/view\/(?:[^/]*-)?(\d+)(?:\/|$)/.exec(new URL(address).pathname)?.[1];
}

/** @example linkedInJobAddress('7') // 'https://www.linkedin.com/jobs/view/7/' */
export function linkedInJobAddress(jobId: string): string {
  return `https://www.linkedin.com/jobs/view/${jobId}/`;
}

/**
 * Whether the extension can apply at an address: a job on LinkedIn, or on a site whose form it knows.
 * @example canApplyAt('https://careers.acme.com/7') // false
 */
export function canApplyAt(address: string): boolean {
  return siteOf(address) !== undefined || linkedInJobId(address) !== undefined;
}

/** Whether an address is one of those LinkedIn puts in the place of the links people write in posts. */
export function isShortLink(address: string): boolean {
  return hostOf(address) === 'lnkd.in';
}

/** @example hostOf('https://acme.gupy.io/jobs/7') // 'acme.gupy.io'; empty when it is no address */
export function hostOf(address: string): string {
  if (!URL.canParse(address)) return '';
  const { protocol, hostname } = new URL(address);
  // Whoever writes a post chooses its links, and one such as javascript: must never pass for a site.
  return /^https?:$/.test(protocol) ? hostname.toLowerCase() : '';
}

/**
 * The same text for every link to the same job, so a job announced twice is applied to once.
 * @example jobKey('https://jobs.lever.co/acme/1/apply?utm_source=x') // 'jobs.lever.co/acme/1'
 */
export function jobKey(address: string): string {
  if (!URL.canParse(address)) return address;
  return new URL(address).host + jobPath(address) + ownQuery(address);
}

/**
 * The path of a job, the same on its own page and on the one of its form.
 * @example jobPath('https://jobs.lever.co/acme/1/apply') // '/acme/1'
 */
export function jobPath(address: string): string {
  return new URL(address).pathname.replace(/\/$/, '').replace(FORM_PATH, '');
}

/**
 * The part of an address after its path that belongs to the job, without what only tells where the visit came from.
 * @example ownQuery('https://acme.com/jobs?id=7&utm_source=x') // '?id=7'
 */
export function ownQuery(address: string): string {
  const kept = [...new URL(address).searchParams].filter(([name]) => !TRACKING.test(name));
  return kept.length === 0 ? '' : `?${new URLSearchParams(kept)}`;
}

/**
 * Where the form of a job is. Lever and Ashby keep it on a page of its own, below the job's.
 * @example formAddress('https://jobs.lever.co/acme/1?lever-source=x') // 'https://jobs.lever.co/acme/1/apply'
 */
export function formAddress(address: string): string {
  const site = siteOf(address);
  if (site !== 'Lever' && site !== 'Ashby') return address;
  return `${new URL(address).origin}${jobPath(address)}/${site === 'Lever' ? 'apply' : 'application'}`;
}
