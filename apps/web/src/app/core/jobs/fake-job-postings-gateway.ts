import { Provider } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { JobPostingsGateway } from './job-postings-gateway';
import { JobPosting } from './postings';

/**
 * A posting for tests, with the fields that rarely matter already filled in.
 * @example postingFor({ id: 'p1', country: 'US' })
 */
export function postingFor(overrides: Partial<JobPosting> & Pick<JobPosting, 'id'>): JobPosting {
  return {
    title: 'Backend developer',
    company: overrides.id,
    source: 'linkedIn',
    workMode: 'remote',
    seniority: 'mid',
    country: 'BR',
    language: 'pt',
    summary: '',
    requirements: [],
    seenOn: '2026-12-01',
    duplicateKey: `${overrides.id}|backend developer`,
    createdAt: '2026-12-01T10:00:00+00:00',
    updatedAt: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

/** Three postings: two in Brazil, one abroad; most recently seen first. */
export const SAMPLE_POSTINGS: readonly JobPosting[] = [
  postingFor({
    id: 'li-1',
    seenOn: '2026-12-05',
    requirements: [
      { name: 'C#', level: 'required' },
      { name: 'Azure', level: 'required' },
    ],
  }),
  postingFor({
    id: 'gh-2',
    country: 'US',
    language: 'en',
    seenOn: '2026-12-03',
    requirements: [
      { name: 'C#', level: 'required' },
      { name: 'AWS', level: 'required' },
      { name: 'English', level: 'desired' },
    ],
  }),
  postingFor({
    id: 'gupy-3',
    source: 'gupy',
    seenOn: '2026-11-20',
    requirements: [
      { name: 'Azure', level: 'required' },
      { name: 'Docker', level: 'desired' },
    ],
  }),
];

/** Postings kept in memory for tests; it remembers the days it was asked from and can be made to fail. */
export class FakeJobPostingsGateway extends JobPostingsGateway {
  postings: readonly JobPosting[] = SAMPLE_POSTINGS;
  failNextList = false;
  readonly askedSince: string[] = [];

  override list(since: string): Observable<readonly JobPosting[]> {
    this.askedSince.push(since);
    if (this.failNextList) {
      this.failNextList = false;
      return throwError(() => new Error('Could not list postings'));
    }
    return of(this.postings.filter((posting) => posting.seenOn >= since));
  }
}

/**
 * Provides a fake postings gateway, for page tests that open the Skills page.
 * @example TestBed.configureTestingModule({ providers: [provideFakeJobPostingsGateway()] })
 */
export function provideFakeJobPostingsGateway(
  gateway: FakeJobPostingsGateway = new FakeJobPostingsGateway(),
): Provider {
  return { provide: JobPostingsGateway, useValue: gateway };
}
