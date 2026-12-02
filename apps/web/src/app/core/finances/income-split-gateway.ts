import { Observable } from 'rxjs';
import { IncomeSplit, IncomeSplitMove } from './income-split';

/**
 * Port to wherever the income split plan is stored. `app.config.ts` binds it to the HTTP adapter and
 * tests to a fake.
 */
export abstract class IncomeSplitGateway {
  /** The saved plan; an empty one before the first save. */
  abstract get(): Observable<IncomeSplit>;

  /** Replaces the whole plan; answers with the stored version. */
  abstract save(split: IncomeSplit): Observable<IncomeSplit>;

  /** The money moved between parts in a `YYYY-MM` month, oldest first. */
  abstract listMoves(month: string): Observable<readonly IncomeSplitMove[]>;

  /** Stores a move under its id, replacing the one with that id; answers with the stored version. */
  abstract saveMove(move: IncomeSplitMove): Observable<IncomeSplitMove>;

  /** Removes a move; removing one that is not there succeeds. */
  abstract removeMove(id: string): Observable<void>;
}
