import { Observable, of, throwError } from 'rxjs';
import { BlockOutcomesGateway } from './block-outcomes-gateway';
import { BlockAdvance, BlockExtension, BlockOutcome } from './day-plan';

/** Test double answering synchronously from memory; set `failure` to make the next calls fail. */
export class FakeBlockOutcomesGateway extends BlockOutcomesGateway {
  failure: Error | undefined;
  /** Calls to `record`, in order. */
  readonly recorded: { readonly isoDay: string; readonly outcome: BlockOutcome }[] = [];
  /** Calls to `undo`, in order. */
  readonly undone: {
    readonly isoDay: string;
    readonly routineId: string;
    readonly blockId: string;
  }[] = [];

  constructor(private readonly outcomes: readonly BlockOutcome[] = []) {
    super();
  }

  /** Days `list` was asked for, in order. */
  readonly listedDays: string[] = [];
  /** Outcomes recorded on given days, answered by `list` for those days instead of the default ones. */
  readonly outcomesOnDay = new Map<string, readonly BlockOutcome[]>();

  override list(isoDay: string): Observable<readonly BlockOutcome[]> {
    this.listedDays.push(isoDay);
    if (this.failure !== undefined) return throwError(() => this.failure);
    return of(this.outcomesOnDay.get(isoDay) ?? this.outcomes);
  }

  override record(isoDay: string, outcome: BlockOutcome): Observable<BlockOutcome> {
    this.recorded.push({ isoDay, outcome });
    return this.failure === undefined ? of(outcome) : throwError(() => this.failure);
  }

  override undo(isoDay: string, routineId: string, blockId: string): Observable<void> {
    this.undone.push({ isoDay, routineId, blockId });
    return this.failure === undefined ? of(undefined) : throwError(() => this.failure);
  }

  /** What `listExtensions` answers for every day. */
  extensions: readonly BlockExtension[] = [];
  /** Calls to `extend`, in order. */
  readonly extended: { readonly isoDay: string; readonly extension: BlockExtension }[] = [];
  /** Block ids passed to `removeExtension`, in order. */
  readonly removedExtensions: string[] = [];

  override listExtensions(): Observable<readonly BlockExtension[]> {
    return this.failure === undefined ? of(this.extensions) : throwError(() => this.failure);
  }

  override extend(isoDay: string, extension: BlockExtension): Observable<BlockExtension> {
    this.extended.push({ isoDay, extension });
    return this.failure === undefined ? of(extension) : throwError(() => this.failure);
  }

  override removeExtension(_: string, __: string, blockId: string): Observable<void> {
    this.removedExtensions.push(blockId);
    return this.failure === undefined ? of(undefined) : throwError(() => this.failure);
  }

  /** What `listAdvances` answers for every day. */
  advances: readonly BlockAdvance[] = [];
  /** Calls to `advance`, in order. */
  readonly advanced: { readonly isoDay: string; readonly advance: BlockAdvance }[] = [];
  /** Block ids passed to `removeAdvance`, in order. */
  readonly removedAdvances: string[] = [];

  override listAdvances(): Observable<readonly BlockAdvance[]> {
    return this.failure === undefined ? of(this.advances) : throwError(() => this.failure);
  }

  override advance(isoDay: string, advance: BlockAdvance): Observable<BlockAdvance> {
    this.advanced.push({ isoDay, advance });
    return this.failure === undefined ? of(advance) : throwError(() => this.failure);
  }

  override removeAdvance(_: string, __: string, blockId: string): Observable<void> {
    this.removedAdvances.push(blockId);
    return this.failure === undefined ? of(undefined) : throwError(() => this.failure);
  }
}
