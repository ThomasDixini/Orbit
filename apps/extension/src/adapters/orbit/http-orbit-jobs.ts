import { OrbitJobs, SentApplication } from '../../application/record-applications';

const MAX_NAME_LENGTH = 80;

/** Where Orbit runs and the token the user created in it. */
export interface OrbitAccess {
  readonly address: string;
  readonly token: string;
}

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
    const { address, token } = await this.access();
    const response = await fetch(`${address.replace(/\/$/, '')}/api/jobs${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    if (response.ok) return response;
    throw new Error(`Expected Orbit to accept ${method} /jobs${path}, received ${response.status}`);
  }
}

function newJob(application: SentApplication): object {
  return {
    title: application.title.slice(0, MAX_NAME_LENGTH),
    company: application.company.slice(0, MAX_NAME_LENGTH),
    source: 'linkedIn',
    workMode: workModeOf(application.place),
    requirements: [],
    initialStatus: 'applied',
    on: application.on,
    url: `https://www.linkedin.com/jobs/view/${application.jobId.replace(/^li-/, '')}`,
    notes: notesOf(application),
  };
}

/** The agents read the channel and the place from these lines, so they keep the wording of the job applier. */
function notesOf(application: SentApplication): string {
  const sent = `Candidatura enviada via Easy Apply em ${application.on} com ${application.resumeName}.`;
  return `${sent}\nLocal: ${application.place}`;
}

/** LinkedIn writes the work mode after the place and leaves it out of most jobs on site. */
function workModeOf(place: string): string {
  if (/remot/i.test(place)) return 'remote';
  return /h[íi]brid|hybrid/i.test(place) ? 'hybrid' : 'onSite';
}
