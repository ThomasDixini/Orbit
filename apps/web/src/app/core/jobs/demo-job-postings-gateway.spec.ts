import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Clock } from '../calendar/clock';
import { DemoJobPostingsGateway } from './demo-job-postings-gateway';
import { marketSample } from './postings';

class FixedClock extends Clock {
  override now(): Date {
    return new Date(2026, 11, 9, 10, 0);
  }
}

let gateway: DemoJobPostingsGateway;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [{ provide: Clock, useValue: new FixedClock() }, DemoJobPostingsGateway],
  });
  gateway = TestBed.inject(DemoJobPostingsGateway);
});

describe('DemoJobPostingsGateway', () => {
  it('lists every posting of the year, most recently seen first', async () => {
    const postings = await firstValueFrom(gateway.list('2025-12-10'));

    expect(postings.length).toBe(21);
    const days = postings.map((posting) => posting.seenOn);
    expect(days).toEqual([...days].sort().reverse());
  });

  it('dates the postings back from the demo clock', async () => {
    const [latest] = await firstValueFrom(gateway.list('2026-11-10'));

    expect(latest.seenOn).toBe('2026-12-07');
  });

  it('lists only the postings seen since the day', async () => {
    const postings = await firstValueFrom(gateway.list('2026-11-10'));

    expect(postings.every((posting) => posting.seenOn >= '2026-11-10')).toBe(true);
    expect(postings.length).toBe(12);
  });

  it('holds one job posted on two sites, counted once in the sample', async () => {
    const postings = await firstValueFrom(gateway.list('2025-12-10'));

    expect(marketSample(postings, 'all').length).toBe(20);
  });

  it('holds postings in Brazil and abroad', async () => {
    const postings = await firstValueFrom(gateway.list('2025-12-10'));

    expect(marketSample(postings, 'abroad').length).toBe(6);
  });
});
