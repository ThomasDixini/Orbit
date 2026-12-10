import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject } from 'rxjs';
import { Clock } from '../calendar/clock';
import { FakeJobPostingsGateway, SAMPLE_POSTINGS } from './fake-job-postings-gateway';
import { JobPostingsGateway } from './job-postings-gateway';
import { JobPosting } from './postings';
import { PostingsStore } from './postings-store';

class FixedClock extends Clock {
  override now(): Date {
    return new Date(2026, 11, 9, 10, 0);
  }
}

/** Records reported errors instead of logging them. */
class RecordingErrorHandler extends ErrorHandler {
  readonly errors: unknown[] = [];

  override handleError(error: unknown): void {
    this.errors.push(error);
  }
}

/** Lists that stay open until a test answers them, to play out overlapping loads. */
class ControlledGateway extends JobPostingsGateway {
  readonly pending: Subject<readonly JobPosting[]>[] = [];

  override list(): Observable<readonly JobPosting[]> {
    const reply = new Subject<readonly JobPosting[]>();
    this.pending.push(reply);
    return reply;
  }
}

function createStore(gateway: JobPostingsGateway = new FakeJobPostingsGateway()): {
  store: PostingsStore;
  errors: RecordingErrorHandler;
} {
  const errors = new RecordingErrorHandler();
  TestBed.configureTestingModule({
    providers: [
      PostingsStore,
      { provide: JobPostingsGateway, useValue: gateway },
      { provide: Clock, useValue: new FixedClock() },
      { provide: ErrorHandler, useValue: errors },
    ],
  });
  return { store: TestBed.inject(PostingsStore), errors };
}

describe('PostingsStore', () => {
  it('loads nothing until a period is asked for', () => {
    const gateway = new FakeJobPostingsGateway();
    const { store } = createStore(gateway);

    expect(gateway.askedSince).toEqual([]);
    expect(store.isLoaded()).toBe(false);
  });

  it('loads the postings of the period ending today', () => {
    const gateway = new FakeJobPostingsGateway();
    const { store } = createStore(gateway);

    store.loadPeriod(30);

    expect(gateway.askedSince).toEqual(['2026-11-10']);
    expect(store.postings()).toEqual(SAMPLE_POSTINGS);
    expect(store.isLoaded()).toBe(true);
  });

  it('does not ask again for the period already loaded', () => {
    const gateway = new FakeJobPostingsGateway();
    const { store } = createStore(gateway);

    store.loadPeriod(30);
    store.loadPeriod(30);

    expect(gateway.askedSince).toEqual(['2026-11-10']);
  });

  it('reports a failed load and loads the same period again on reload', () => {
    const gateway = new FakeJobPostingsGateway();
    gateway.failNextList = true;
    const { store, errors } = createStore(gateway);

    store.loadPeriod(90);
    expect(store.hasLoadFailed()).toBe(true);
    expect(errors.errors.length).toBe(1);
    store.reload();

    expect(gateway.askedSince).toEqual(['2026-09-11', '2026-09-11']);
    expect(store.hasLoadFailed()).toBe(false);
    expect(store.isLoaded()).toBe(true);
  });

  it('drops an answer overtaken by a newer period', () => {
    const gateway = new ControlledGateway();
    const { store } = createStore(gateway);
    store.loadPeriod(30);
    store.loadPeriod(90);

    gateway.pending[1].next([SAMPLE_POSTINGS[2]]);
    gateway.pending[0].next(SAMPLE_POSTINGS);

    expect(store.postings()).toEqual([SAMPLE_POSTINGS[2]]);
  });

  it('does nothing on reload before any period was asked for', () => {
    const gateway = new FakeJobPostingsGateway();
    const { store } = createStore(gateway);

    store.reload();

    expect(gateway.askedSince).toEqual([]);
  });
});
