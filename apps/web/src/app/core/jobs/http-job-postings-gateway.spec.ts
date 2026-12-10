import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SAMPLE_POSTINGS } from './fake-job-postings-gateway';
import { HttpJobPostingsGateway } from './http-job-postings-gateway';
import { JobPosting } from './postings';

let httpTesting: HttpTestingController;
let gateway: HttpJobPostingsGateway;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), HttpJobPostingsGateway],
  });
  httpTesting = TestBed.inject(HttpTestingController);
  gateway = TestBed.inject(HttpJobPostingsGateway);
});

afterEach(() => httpTesting.verify());

describe('HttpJobPostingsGateway', () => {
  it('lists the postings seen since a day from the API', () => {
    let received: readonly JobPosting[] = [];

    gateway.list('2026-11-10').subscribe((postings) => (received = postings));
    httpTesting
      .expectOne({ method: 'GET', url: '/api/job-postings?since=2026-11-10' })
      .flush(SAMPLE_POSTINGS);

    expect(received).toEqual(SAMPLE_POSTINGS);
  });
});
