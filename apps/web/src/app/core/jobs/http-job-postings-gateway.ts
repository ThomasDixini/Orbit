import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { JobPostingsGateway } from './job-postings-gateway';
import { JobPosting } from './postings';

const POSTINGS_URL = '/api/job-postings';

/** Job postings stored by the Orbit API, where the OpenBot scout records them. */
@Injectable()
export class HttpJobPostingsGateway extends JobPostingsGateway {
  private readonly httpClient = inject(HttpClient);

  override list(since: string): Observable<readonly JobPosting[]> {
    const params = new HttpParams().set('since', since);
    return this.httpClient.get<readonly JobPosting[]>(POSTINGS_URL, { params });
  }
}
