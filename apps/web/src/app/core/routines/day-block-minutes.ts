import { Signal, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { BlockMinutes } from './day-plan';

type BlockKey = Pick<BlockMinutes, 'routineId' | 'blockId'>;

/** Where one kind of per-block minutes (extensions or advances) is stored. */
export interface BlockMinutesSource {
  list(isoDay: string): Observable<readonly BlockMinutes[]>;
  save(isoDay: string, entry: BlockMinutes): Observable<unknown>;
  remove(isoDay: string, routineId: string, blockId: string): Observable<unknown>;
}

/** Reports a failed request of a day, running the rollback if that day is still shown. */
export type RejectedChange = (error: unknown, isoDay: string, rollback: () => void) => void;

/**
 * Minutes the blocks of the day on screen were adjusted by. Changes apply locally first and roll
 * back if the source rejects them.
 */
export class DayBlockMinutes {
  private readonly list = signal<readonly BlockMinutes[]>([]);

  readonly entries: Signal<readonly BlockMinutes[]> = this.list.asReadonly();

  constructor(
    private readonly source: BlockMinutesSource,
    private readonly shownDay: () => string,
    private readonly rejected: RejectedChange,
  ) {}

  /** Forgets the list, when another day is about to be shown. */
  clear(): void {
    this.list.set([]);
  }

  /** Reads a day; an answer for a day no longer shown is ignored. */
  load(isoDay: string): void {
    this.source.list(isoDay).subscribe({
      next: (entries) => {
        if (this.shownDay() === isoDay) this.list.set(entries);
      },
      error: (error: unknown) => this.rejected(error, isoDay, () => undefined),
    });
  }

  /** Sets a block's minutes, replacing what it had. */
  set(entry: BlockMinutes): void {
    const day = this.shownDay();
    const previous = this.replace(entry, entry);
    this.source.save(day, entry).subscribe({
      error: (error: unknown) =>
        this.rejected(error, day, () => {
          if (this.list().includes(entry)) this.replace(entry, previous);
        }),
    });
  }

  /** Takes a block's minutes away. */
  remove({ routineId, blockId }: BlockKey): void {
    const day = this.shownDay();
    const previous = this.replace({ routineId, blockId }, undefined);
    this.source.remove(day, routineId, blockId).subscribe({
      error: (error: unknown) =>
        this.rejected(error, day, () => {
          if (previous !== undefined) this.replace(previous, previous);
        }),
    });
  }

  /** Swaps the block's entry for `next` (or drops it) and returns the one it had. */
  private replace(block: BlockKey, next: BlockMinutes | undefined): BlockMinutes | undefined {
    const previous = this.list().find(
      (current) => current.routineId === block.routineId && current.blockId === block.blockId,
    );
    const others = this.list().filter((current) => current !== previous);
    this.list.set(next === undefined ? others : [...others, next]);
    return previous;
  }
}
