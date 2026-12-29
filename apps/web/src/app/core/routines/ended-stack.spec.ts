import { DayPiece } from './day-clock';
import { EndedPiece, stackDown, stackUpFrom } from './ended-stack';
import { Routine, RoutineBlock } from './routine';

const DAY: Routine = {
  id: 'day',
  name: 'Day',
  days: [0],
  start: '08:00',
  end: '18:00',
  blocks: [],
};
/** 17:00, in minutes from the start of the day. */
const NOW = 540;

function block(id: string, start: string, end: string): RoutineBlock {
  return { id, name: id, start, end };
}

function stackUp(
  blocks: readonly RoutineBlock[],
  planned: Readonly<Record<string, number>>,
  pending: readonly DayPiece[] = [],
): EndedPiece[] {
  return stackUpFrom(NOW, blocks, DAY, new Map(Object.entries(planned)), pending);
}

function placement({ block: { id }, start, end }: DayPiece): readonly [string, number, number] {
  return [id, start, end];
}

describe('stackUpFrom', () => {
  it('keeps short blocks that ran their whole time in their own slots', () => {
    const blocks = [block('meal', '12:00', '12:20'), block('snack', '15:00', '15:10')];

    const pieces = stackUp(blocks, { meal: 20, snack: 10 });

    expect(pieces.map(placement)).toEqual([
      ['snack', 420, 430],
      ['meal', 240, 260],
    ]);
    expect(pieces.map((piece) => piece.columns)).toEqual([1, 1]);
  });

  it('gives blocks cut short at different times a row each', () => {
    const blocks = [block('meal', '12:00', '12:02'), block('snack', '15:00', '15:02')];

    const pieces = stackUp(blocks, { meal: 45, snack: 45 });

    expect(pieces.map(placement)).toEqual([
      ['snack', 392, 422],
      ['meal', 212, 242],
    ]);
  });

  it('puts blocks cut short one after the other in one row, oldest on the left', () => {
    const blocks = [block('first', '12:00', '12:03'), block('second', '12:03', '12:03')];

    const pieces = stackUp(blocks, { first: 45, second: 45 });

    expect(pieces.map(({ key, row, column }) => [key, row, column])).toEqual([
      ['first#0', 'first#0', 0],
      ['second#0', 'first#0', 1],
    ]);
  });

  it('gives each block cut short its own row beside a block still running', () => {
    const work: DayPiece = { block: block('work', '08:00', '18:00'), key: 'w', start: 0, end: 600 };
    const blocks = [block('first', '12:00', '12:00'), block('second', '12:00', '12:00')];

    const pieces = stackUp(blocks, { first: 45, second: 45 }, [work]);

    expect(pieces.map(placement)).toEqual([
      ['second', 210, 240],
      ['first', 180, 210],
    ]);
  });

  it('leaves a block that ended during a longer one where it was', () => {
    const blocks = [block('work', '09:00', '17:00'), block('meal', '12:00', '12:20')];

    const pieces = stackUp(blocks, { work: 480, meal: 20 });

    expect(pieces.map(placement)).toEqual([
      ['work', 60, 540],
      ['meal', 240, 260],
    ]);
  });
});

describe('stackDown', () => {
  it('draws blocks cut short at their planned length, one after the other', () => {
    const blocks = [block('first', '12:00', '12:03'), block('second', '12:03', '12:03')];

    const pieces = stackDown(blocks, DAY, new Map(Object.entries({ first: 60, second: 45 })));

    expect(pieces.map(placement)).toEqual([
      ['first', 240, 300],
      ['second', 300, 345],
    ]);
  });

  it('leaves a block that ended during a longer one where it was', () => {
    const blocks = [block('work', '09:00', '17:00'), block('meal', '12:00', '12:20')];

    const pieces = stackDown(blocks, DAY, new Map(Object.entries({ work: 480, meal: 20 })));

    expect(pieces.map(placement)).toEqual([
      ['work', 60, 540],
      ['meal', 240, 260],
    ]);
  });
});
