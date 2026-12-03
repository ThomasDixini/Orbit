import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SAMPLE_JOBS } from './fake-jobs-gateway';
import { HttpJobsGateway } from './http-jobs-gateway';
import { JobApplication, JobDraft, OwnedSkill } from './jobs';

const JOB: JobApplication = SAMPLE_JOBS[0];
const DRAFT: JobDraft = {
  title: 'Backend developer',
  company: 'Acme',
  source: 'linkedIn',
  workMode: 'onSite',
  requirements: [{ name: 'C#', level: 'required' }],
  initialStatus: 'saved',
  on: '2026-11-03',
};

let httpTesting: HttpTestingController;
let gateway: HttpJobsGateway;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), HttpJobsGateway],
  });
  httpTesting = TestBed.inject(HttpTestingController);
  gateway = TestBed.inject(HttpJobsGateway);
});

afterEach(() => httpTesting.verify());

describe('HttpJobsGateway', () => {
  it('lists jobs from the API', () => {
    let received: readonly JobApplication[] = [];

    gateway.list().subscribe((jobs) => (received = jobs));
    httpTesting.expectOne({ method: 'GET', url: '/api/jobs' }).flush([JOB]);

    expect(received).toEqual([JOB]);
  });

  it('puts the draft at the escaped id', () => {
    gateway.save('j 1', DRAFT).subscribe();

    const request = httpTesting.expectOne({ method: 'PUT', url: '/api/jobs/j%201' });
    expect(request.request.body).toEqual(DRAFT);
    request.flush(JOB);
  });

  it('posts a move to the moves path', () => {
    gateway.move('j1', 'applied', '2026-11-05').subscribe();

    const request = httpTesting.expectOne({ method: 'POST', url: '/api/jobs/j1/moves' });
    expect(request.request.body).toEqual({ status: 'applied', on: '2026-11-05' });
    request.flush(JOB);
  });

  it('deletes the last move', () => {
    let received: JobApplication | undefined;

    gateway.undoMove('j1').subscribe((job) => (received = job));
    httpTesting.expectOne({ method: 'DELETE', url: '/api/jobs/j1/moves/last' }).flush(JOB);

    expect(received).toEqual(JOB);
  });

  it('deletes a job', () => {
    let isDone = false;

    gateway.delete('j1').subscribe({ complete: () => (isDone = true) });
    httpTesting.expectOne({ method: 'DELETE', url: '/api/jobs/j1' }).flush(null);

    expect(isDone).toBe(true);
  });

  it('lists owned skills', () => {
    let received: readonly OwnedSkill[] = [];

    gateway.listOwnedSkills().subscribe((skills) => (received = skills));
    httpTesting
      .expectOne({ method: 'GET', url: '/api/owned-skills' })
      .flush([{ name: 'C#', key: 'c#' }]);

    expect(received).toEqual([{ name: 'C#', key: 'c#' }]);
  });

  it('puts an owned skill by name', () => {
    gateway.addOwnedSkill('C#').subscribe();

    const request = httpTesting.expectOne({ method: 'PUT', url: '/api/owned-skills' });
    expect(request.request.body).toEqual({ name: 'C#' });
    request.flush({ name: 'C#', key: 'c#' });
  });

  it('encodes the skill name when removing it', () => {
    gateway.removeOwnedSkill('C#').subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.method === 'DELETE' && candidate.url === '/api/owned-skills',
    );
    expect(request.request.params.get('name')).toBe('C#');
    expect(request.request.urlWithParams).toBe('/api/owned-skills?name=C%23');
    request.flush(null);
  });
});
