import { APIRequestContext, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export type SeededJobStatus = 'saved' | 'applied' | 'inReview' | 'interview' | 'offer' | 'rejected';

export interface SeededJob {
  readonly title: string;
  readonly company: string;
  readonly requirements?: readonly {
    readonly name: string;
    readonly level: 'required' | 'desired';
  }[];
  readonly initialStatus: SeededJobStatus;
  /** Days before today the job entered its initial status; 0 is today. */
  readonly daysAgo?: number;
}

/**
 * The local calendar day `daysAgo` days before today, spelled as the API spells days.
 * @example isoDayAgo(0) // today, e.g. '2026-12-03'
 */
export function isoDayAgo(daysAgo: number): string {
  const day = new Date();
  day.setDate(day.getDate() - daysAgo);
  const month = String(day.getMonth() + 1).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${String(day.getDate()).padStart(2, '0')}`;
}

/**
 * Saves a job straight through the API and gives back its id.
 * @example const id = await createJob(request, { title: 'Dev', company: 'Acme', initialStatus: 'applied', daysAgo: 3 })
 */
export async function createJob(request: APIRequestContext, job: SeededJob): Promise<string> {
  const id = randomUUID();
  const response = await request.put(`/api/jobs/${id}`, {
    data: {
      title: job.title,
      company: job.company,
      source: 'other',
      workMode: 'remote',
      requirements: job.requirements ?? [],
      initialStatus: job.initialStatus,
      on: isoDayAgo(job.daysAgo ?? 0),
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return id;
}

/**
 * Moves a job to a status on a day through the API.
 * @example await moveJob(request, id, 'inReview', 2)
 */
export async function moveJob(
  request: APIRequestContext,
  id: string,
  status: SeededJobStatus,
  daysAgo = 0,
): Promise<void> {
  const response = await request.post(`/api/jobs/${id}/moves`, {
    data: { status, on: isoDayAgo(daysAgo) },
  });
  expect(response.ok()).toBe(true);
}

/**
 * Removes a skill from the owned ones through the API; harmless when it is not owned.
 * @example await removeOwnedSkill(request, skill)
 */
export async function removeOwnedSkill(request: APIRequestContext, name: string): Promise<void> {
  const response = await request.delete(`/api/owned-skills?name=${encodeURIComponent(name)}`);
  expect(response.ok()).toBe(true);
}
