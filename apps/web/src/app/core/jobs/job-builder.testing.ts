import { JobApplication, JobRequirement, JobSource, JobStatus, JobStatusChange } from './jobs';

/** What a test sets on a job; everything else gets a neutral value. */
export interface JobBlueprint {
  readonly id?: string;
  readonly title?: string;
  readonly company?: string;
  readonly source?: JobSource;
  readonly requirements?: readonly JobRequirement[];
  readonly changes?: readonly JobStatusChange[];
}

/**
 * A job whose status is the one of its last change; test helper for the calculation modules.
 * @example buildJob({ id: 'a', changes: [{ status: 'saved', on: '2026-11-01' }] })
 */
export function buildJob(blueprint: JobBlueprint = {}): JobApplication {
  const changes = blueprint.changes ?? [{ status: 'saved', on: '2026-11-01' }];
  const status: JobStatus = changes[changes.length - 1]?.status ?? 'saved';
  return {
    id: blueprint.id ?? 'job',
    title: blueprint.title ?? 'Developer',
    company: blueprint.company ?? 'Acme',
    source: blueprint.source ?? 'other',
    workMode: 'remote',
    notes: '',
    requirements: blueprint.requirements ?? [],
    status,
    statusChanges: changes,
    createdAt: '2026-11-01T10:00:00+00:00',
    updatedAt: '2026-11-01T10:00:00+00:00',
  };
}

/**
 * A change list that walks through the statuses, one per day from 2026-11-01.
 * @example walk('saved', 'applied') // [{ status: 'saved', on: '2026-11-01' }, { status: 'applied', on: '2026-11-02' }]
 */
export function walk(...statuses: readonly JobStatus[]): readonly JobStatusChange[] {
  return statuses.map((status, index) => ({
    status,
    on: `2026-11-${String(index + 1).padStart(2, '0')}`,
  }));
}
