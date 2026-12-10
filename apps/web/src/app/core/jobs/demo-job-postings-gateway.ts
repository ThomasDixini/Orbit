import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { Clock } from '../calendar/clock';
import { seedPostings } from './demo-postings-seed';
import { JobPostingsGateway } from './job-postings-gateway';
import { JobPosting } from './postings';

/** Most recently seen first, ties by id, like the API lists them. */
function bySeenThenId(first: JobPosting, second: JobPosting): number {
  return second.seenOn.localeCompare(first.seenOn) || first.id.localeCompare(second.id);
}

/** The demo's market sample, kept in memory and dated from the demo clock; nothing is sent anywhere. */
@Injectable()
export class DemoJobPostingsGateway extends JobPostingsGateway {
  private readonly postings = seedPostings(inject(Clock).now());

  override list(since: string): Observable<readonly JobPosting[]> {
    return of(this.postings.filter((posting) => posting.seenOn >= since).sort(bySeenThenId));
  }
}
