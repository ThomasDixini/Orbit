import { Observable } from 'rxjs';
import { BlockAdvance, BlockExtension, BlockOutcome } from './day-plan';

/**
 * Port to wherever the blocks completed, skipped, extended or advanced each day are stored. The store depends on
 * this class only; `app.config.ts` binds it to the HTTP adapter and tests to a fake.
 */
export abstract class BlockOutcomesGateway {
  /** Outcomes recorded on an ISO date, in the order they were recorded. */
  abstract list(isoDay: string): Observable<readonly BlockOutcome[]>;

  /** Records an outcome on an ISO date; recording the same block again replaces it. */
  abstract record(isoDay: string, outcome: BlockOutcome): Observable<BlockOutcome>;

  /** Removes a block's outcome on an ISO date; removing one that is not there succeeds. */
  abstract undo(isoDay: string, routineId: string, blockId: string): Observable<void>;

  /** Extra time blocks got on an ISO date. */
  abstract listExtensions(isoDay: string): Observable<readonly BlockExtension[]>;

  /** Sets a block's extra time on an ISO date; setting it again replaces it. */
  abstract extend(isoDay: string, extension: BlockExtension): Observable<BlockExtension>;

  /** Removes a block's extra time on an ISO date; removing one that is not there succeeds. */
  abstract removeExtension(isoDay: string, routineId: string, blockId: string): Observable<void>;

  /** Blocks moved earlier on an ISO date. */
  abstract listAdvances(isoDay: string): Observable<readonly BlockAdvance[]>;

  /** Sets how much earlier a block happens on an ISO date; setting it again replaces it. */
  abstract advance(isoDay: string, advance: BlockAdvance): Observable<BlockAdvance>;

  /** Puts a block back to its planned hours on an ISO date; succeeds when it already is. */
  abstract removeAdvance(isoDay: string, routineId: string, blockId: string): Observable<void>;
}
