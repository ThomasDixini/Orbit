import { Goal } from './goal';
import {
  inWeekOf,
  takesWeekTargets,
  weekKindIds,
  weekTargetOf,
  withWeekTarget,
} from './goal-week-targets';
import { NO_ROTATION, RoutineRotation } from './routine-rotation';

/** Normal for two weeks (with a weekend routine), then Intense, then Light, from Monday 2026-11-02. */
const ROTATION: RoutineRotation = {
  startsOn: '2026-11-02',
  steps: [
    { routineIds: ['normal', 'weekend'], weeks: 2 },
    { routineIds: ['intense'], weeks: 1 },
    { routineIds: ['light'], weeks: 1 },
  ],
};
const NORMAL_WEEK = '2026-11-04';
const INTENSE_WEEK = '2026-11-18';
const LIGHT_WEEK = '2026-11-25';

const DRAWING: Goal = {
  id: 'g1',
  categoryId: 'drawing',
  title: 'Draw',
  type: 'frequency',
  period: 'weekly',
  done: 1,
  target: 3,
  weekTargets: [
    { routineId: 'intense', target: 0 },
    { routineId: 'light', target: 2 },
  ],
};

describe('takesWeekTargets', () => {
  it('is true for a weekly frequency goal only', () => {
    expect([
      takesWeekTargets({ type: 'frequency', period: 'weekly' }),
      takesWeekTargets({ type: 'frequency', period: 'monthly' }),
      takesWeekTargets({ type: 'objective', period: 'weekly' }),
    ]).toEqual([true, false, false]);
  });
});

describe('weekTargetOf', () => {
  it('uses the target set for the kind of week the day falls in', () => {
    expect([
      weekTargetOf(DRAWING, ROTATION, INTENSE_WEEK),
      weekTargetOf(DRAWING, ROTATION, LIGHT_WEEK),
    ]).toEqual([0, 2]);
  });

  it('uses the usual target in a kind of week with none set', () => {
    expect(weekTargetOf(DRAWING, ROTATION, NORMAL_WEEK)).toBe(3);
  });

  it('uses the usual target while the rotation is off', () => {
    expect(weekTargetOf(DRAWING, NO_ROTATION, INTENSE_WEEK)).toBe(3);
  });

  it('matches any routine of the week, the first one listed winning', () => {
    const goal: Goal = {
      ...DRAWING,
      weekTargets: [
        { routineId: 'weekend', target: 1 },
        { routineId: 'normal', target: 4 },
      ],
    };

    expect(weekTargetOf(goal, ROTATION, NORMAL_WEEK)).toBe(4);
  });

  it('ignores targets on a goal that is not weekly', () => {
    expect(weekTargetOf({ ...DRAWING, period: 'monthly' }, ROTATION, INTENSE_WEEK)).toBe(3);
  });
});

describe('inWeekOf', () => {
  it('replaces the target with the week one', () => {
    expect(inWeekOf(DRAWING, ROTATION, LIGHT_WEEK)).toEqual({ ...DRAWING, target: 2 });
  });

  it('returns the same goal when the target does not change', () => {
    expect(inWeekOf(DRAWING, ROTATION, NORMAL_WEEK)).toBe(DRAWING);
  });
});

describe('weekKindIds', () => {
  it('lists the first routine of each step once, in rotation order', () => {
    const rotation: RoutineRotation = {
      ...ROTATION,
      steps: [...ROTATION.steps, { routineIds: ['normal'], weeks: 1 }],
    };

    expect(weekKindIds(rotation)).toEqual(['normal', 'intense', 'light']);
  });

  it('is empty while the rotation is off', () => {
    expect(weekKindIds(NO_ROTATION)).toEqual([]);
  });
});

describe('withWeekTarget', () => {
  it('adds a kind of week last', () => {
    expect(withWeekTarget([{ routineId: 'intense', target: 0 }], 'light', 2)).toEqual([
      { routineId: 'intense', target: 0 },
      { routineId: 'light', target: 2 },
    ]);
  });

  it('changes a kind of week in place', () => {
    expect(withWeekTarget(DRAWING.weekTargets ?? [], 'intense', 1)).toEqual([
      { routineId: 'intense', target: 1 },
      { routineId: 'light', target: 2 },
    ]);
  });

  it('takes a kind of week out when its count is cleared', () => {
    expect(withWeekTarget(DRAWING.weekTargets ?? [], 'intense', undefined)).toEqual([
      { routineId: 'light', target: 2 },
    ]);
  });
});
