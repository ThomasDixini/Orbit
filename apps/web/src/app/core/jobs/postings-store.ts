import { ErrorHandler, Injectable, inject, signal } from '@angular/core';
import { Clock } from '../calendar/clock';
import { isoDate } from '../calendar/date-label';
import { JobPostingsGateway } from './job-postings-gateway';
import { JobPosting, marketSince } from './postings';

/**
 * The postings seen on the market over a period, for the Skills page. Provided by the page and only
 * loaded when the page asks for a period, so opening the page on the user's own jobs costs no request.
 */
@Injectable()
export class PostingsStore {
  private readonly gateway = inject(JobPostingsGateway);
  private readonly clock = inject(Clock);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly postingList = signal<readonly JobPosting[]>([]);
  private readonly loaded = signal(false);
  private readonly loadFailed = signal(false);
  private loadedDays?: number;
  /** Counts load requests, so an answer overtaken by a newer one is dropped. */
  private loadRequest = 0;

  readonly postings = this.postingList.asReadonly();
  readonly isLoaded = this.loaded.asReadonly();
  readonly hasLoadFailed = this.loadFailed.asReadonly();

  /**
   * Loads the postings first seen in the last `days` days, today included; asking again for the period
   * already loaded sends nothing.
   * @example store.loadPeriod(30)
   */
  loadPeriod(days: number): void {
    if (days === this.loadedDays && !this.loadFailed()) return;
    this.loadedDays = days;
    this.load(days);
  }

  /**
   * Loads the same period again after a failed load.
   * @example store.reload()
   */
  reload(): void {
    if (this.loadedDays === undefined) return;
    this.load(this.loadedDays);
  }

  private load(days: number): void {
    const request = ++this.loadRequest;
    this.loaded.set(false);
    this.loadFailed.set(false);
    this.gateway.list(marketSince(isoDate(this.clock.now()), days)).subscribe({
      next: (postings) => {
        if (request !== this.loadRequest) return;
        this.postingList.set(postings);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        if (request !== this.loadRequest) return;
        this.loadFailed.set(true);
        this.errorHandler.handleError(error);
      },
    });
  }
}
