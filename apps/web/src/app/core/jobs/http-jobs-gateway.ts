import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { JobApplication, JobDraft, JobStatus, OwnedSkill } from './jobs';
import { JobsGateway } from './jobs-gateway';

const JOBS_URL = '/api/jobs';
const OWNED_SKILLS_URL = '/api/owned-skills';

/** Jobs and owned skills stored by the Orbit API. */
@Injectable()
export class HttpJobsGateway extends JobsGateway {
  private readonly httpClient = inject(HttpClient);

  override list(): Observable<readonly JobApplication[]> {
    return this.httpClient.get<readonly JobApplication[]>(JOBS_URL);
  }

  override save(id: string, draft: JobDraft): Observable<JobApplication> {
    return this.httpClient.put<JobApplication>(jobUrl(id), draft);
  }

  override move(id: string, status: JobStatus, on: string): Observable<JobApplication> {
    return this.httpClient.post<JobApplication>(`${jobUrl(id)}/moves`, { status, on });
  }

  override undoMove(id: string): Observable<JobApplication> {
    return this.httpClient.delete<JobApplication>(`${jobUrl(id)}/moves/last`);
  }

  override delete(id: string): Observable<void> {
    return this.httpClient.delete<void>(jobUrl(id));
  }

  override listOwnedSkills(): Observable<readonly OwnedSkill[]> {
    return this.httpClient.get<readonly OwnedSkill[]>(OWNED_SKILLS_URL);
  }

  override addOwnedSkill(name: string): Observable<OwnedSkill> {
    return this.httpClient.put<OwnedSkill>(OWNED_SKILLS_URL, { name });
  }

  override removeOwnedSkill(name: string): Observable<void> {
    // HttpParams encodes the value, so "C#" does not turn into a URL fragment.
    const params = new HttpParams().set('name', name);
    return this.httpClient.delete<void>(OWNED_SKILLS_URL, { params });
  }
}

function jobUrl(id: string): string {
  return `${JOBS_URL}/${encodeURIComponent(id)}`;
}
