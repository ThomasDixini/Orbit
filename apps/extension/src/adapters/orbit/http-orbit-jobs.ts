import { OrbitJobs, SentApplication } from '../../application/record-applications';
import { hostOf, siteOf } from '../../domain/sites';
import { callOrbit, OrbitAccess } from './orbit-api';

const MAX_NAME_LENGTH = 80;
const LINKEDIN_ID = /^li-(\d+)$/;

interface OrbitJob {
  readonly id: string;
  readonly status: string;
}

/** Orbit's job tracker, over its API. */
export class HttpOrbitJobs implements OrbitJobs {
  constructor(private readonly access: () => Promise<OrbitAccess>) {}

  async statusOf(jobId: string): Promise<string | undefined> {
    const jobs = (await (await this.call('GET', '')).json()) as readonly OrbitJob[];
    return jobs.find((job) => job.id === jobId)?.status;
  }

  async create(application: SentApplication): Promise<void> {
    await this.call('PUT', `/${application.jobId}`, newJob(application));
  }

  async markApplied(jobId: string, on: string): Promise<void> {
    await this.call('POST', `/${jobId}/moves`, { status: 'applied', on });
  }

  private async call(method: string, path: string, body?: object): Promise<Response> {
    const response = await callOrbit(await this.access(), method, `/jobs${path}`, body);
    if (response.ok) return response;
    throw new Error(`Expected Orbit to accept ${method} /jobs${path}, received ${response.status}`);
  }
}

function newJob(application: SentApplication): object {
  const linkedInId = LINKEDIN_ID.exec(application.jobId)?.[1];
  return {
    title: application.title.slice(0, MAX_NAME_LENGTH),
    company: application.company.slice(0, MAX_NAME_LENGTH),
    source: linkedInId === undefined ? sourceOf(application.address) : 'linkedIn',
    workMode: workModeOf(application.place),
    requirements: [],
    initialStatus: 'applied',
    on: application.on,
    url:
      linkedInId === undefined
        ? application.address
        : `https://www.linkedin.com/jobs/view/${linkedInId}`,
    notes: notesOf(application),
  };
}

function sourceOf(address = ''): string {
  return siteOf(address) === 'Gupy' ? 'gupy' : 'companySite';
}

/** The agents read the channel and the place from these lines, so they keep the wording of the job applier. */
function notesOf({ address, on, resumeName, place }: SentApplication): string {
  const site = address === undefined ? undefined : siteOf(address);
  const channel =
    site === undefined ? 'Easy Apply' : `formulário ${site} (${hostOf(address ?? '')})`;
  return `Candidatura enviada via ${channel} em ${on} com ${resumeName}.\nLocal: ${place}`;
}

/** LinkedIn writes the work mode after the place and leaves it out of most jobs on site. */
function workModeOf(place: string): string {
  if (/remot/i.test(place)) return 'remote';
  return /h[íi]brid|hybrid/i.test(place) ? 'hybrid' : 'onSite';
}
