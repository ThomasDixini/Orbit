import { JobCard } from '../../domain/outcome';
import { hostOf, jobPath, ownQuery, siteOf } from '../../domain/sites';
import { all, textOf, waitFor } from '../page/dom';

const WAIT_MS = 5000;

/** The part of a job's description for search engines that says what the job is. */
interface JobPosting {
  readonly '@type'?: string;
  readonly title?: string;
  readonly hiringOrganization?: { readonly name?: string };
  readonly jobLocation?: Place | readonly Place[];
  readonly jobLocationType?: string;
}

interface Place {
  readonly address?: { readonly addressLocality?: string; readonly addressRegion?: string };
}

/**
 * The job of the open page, read from what the site writes for search engines or, without it, from its heading.
 * @example (await readPosting(location.href)).company // 'Acme'
 */
export async function readPosting(address: string, waitMs = WAIT_MS): Promise<JobCard> {
  // Some of the sites draw the job only after the page has loaded.
  const heading = () => textOf(document.querySelector('h1')) || undefined;
  await waitFor(() => findPosting() ?? heading(), waitMs);
  const posting = findPosting();
  return {
    id: await jobIdAt(address),
    title: posting?.title ?? heading() ?? document.title,
    company: posting?.hiringOrganization?.name ?? companyOf(address),
    place: placeOf(posting),
    address,
  };
}

function findPosting(): JobPosting | undefined {
  return all(document, 'script[type="application/ld+json"]')
    .map((script) => parsed(script.textContent))
    .find((found) => found?.['@type'] === 'JobPosting');
}

/**
 * The id Orbit knows a job by, the same the agents give it, so one found by both is one job.
 * @example await jobIdAt('https://acme.gupy.io/jobs/7') // 'gupy-7'
 */
export async function jobIdAt(address: string): Promise<string> {
  const { origin, pathname } = new URL(address);
  const number = /\/jobs?\/(\d+)/.exec(pathname)?.[1];
  const site = siteOf(address);
  if (number !== undefined && site === 'Gupy') return `gupy-${number}`;
  if (number !== undefined && site === 'Greenhouse') return `gh-${number}`;
  const path = site === undefined ? pathname.replace(/\/$/, '') : jobPath(address);
  return `web-${await digestOf(origin + (path || '/') + ownQuery(address))}`;
}

/**
 * A short name for a text, always the same for the same text.
 * @example (await digestOf('a post')).length // 16
 */
export async function digestOf(words: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words));
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return hex.slice(0, 16);
}

/** The sites give each company its own host, or the first part of the path. */
function companyOf(address: string): string {
  const site = siteOf(address);
  const [first] = hostOf(address).split('.');
  return site === 'InHire' || site === 'Gupy' ? first : new URL(address).pathname.split('/')[1];
}

function placeOf(posting: JobPosting | undefined): string {
  const [first] = [posting?.jobLocation ?? []].flat() as readonly Place[];
  const { addressLocality, addressRegion } = first?.address ?? {};
  const place = [addressLocality, addressRegion].filter(Boolean).join(', ');
  return posting?.jobLocationType === 'TELECOMMUTE' ? `${place} (Remoto)`.trim() : place;
}

function parsed(written: string | null): JobPosting | undefined {
  try {
    return JSON.parse(written ?? '') as JobPosting;
  } catch {
    return undefined;
  }
}
