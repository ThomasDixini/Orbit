import {
  MAX_ROTATION_STEPS,
  MAX_STEP_ROUTINES,
  NO_ROTATION,
  RoutineRotation,
} from './routine-rotation';
import {
  sameRotation,
  withAddedStep,
  withAddedStepRoutine,
  withStart,
  withStepRoutine,
  withStepWeeks,
  withoutRoutine,
  withoutStep,
  withoutStepRoutine,
} from './rotation-edits';

const PLAN: RoutineRotation = {
  startsOn: '2026-11-02',
  steps: [
    { routineIds: ['normal'], weeks: 2 },
    { routineIds: ['light'], weeks: 1 },
  ],
};

/** Two weeks of "Normal" with its weekend, then one of "Intense" with its own. */
const WEEKEND_PLAN: RoutineRotation = {
  startsOn: '2026-11-02',
  steps: [
    { routineIds: ['normal', 'weekend'], weeks: 2 },
    { routineIds: ['intense', 'intense-weekend'], weeks: 1 },
  ],
};

describe('withAddedStep', () => {
  it('starts a new plan on the Monday of this week', () => {
    expect(withAddedStep(NO_ROTATION, 'normal', '2026-11-05')).toEqual({
      startsOn: '2026-11-02',
      steps: [{ routineIds: ['normal'], weeks: 1 }],
    });
  });

  it('adds one week at the end and keeps the start of an existing plan', () => {
    const added = withAddedStep(PLAN, 'intense', '2026-12-10');

    expect(added.startsOn).toBe('2026-11-02');
    expect(added.steps.at(-1)).toEqual({ routineIds: ['intense'], weeks: 1 });
  });

  it('adds nothing once the plan has the most steps it may have', () => {
    const full: RoutineRotation = {
      startsOn: '2026-11-02',
      steps: Array.from({ length: MAX_ROTATION_STEPS }, () => ({
        routineIds: ['normal'],
        weeks: 1,
      })),
    };

    expect(withAddedStep(full, 'light', '2026-11-05')).toBe(full);
  });
});

describe('withStepRoutine', () => {
  it('changes the routine of one step only', () => {
    expect(withStepRoutine(PLAN, 1, 0, 'intense').steps).toEqual([
      { routineIds: ['normal'], weeks: 2 },
      { routineIds: ['intense'], weeks: 1 },
    ]);
  });

  it('changes only the routine at the slot', () => {
    expect(withStepRoutine(WEEKEND_PLAN, 0, 1, 'light').steps[0].routineIds).toEqual([
      'normal',
      'light',
    ]);
  });

  it('swaps places with a routine the step already follows', () => {
    expect(withStepRoutine(WEEKEND_PLAN, 0, 0, 'weekend').steps[0].routineIds).toEqual([
      'weekend',
      'normal',
    ]);
  });
});

describe('withAddedStepRoutine', () => {
  it('adds the routine last in the step', () => {
    expect(withAddedStepRoutine(PLAN, 0, 'weekend').steps[0].routineIds).toEqual([
      'normal',
      'weekend',
    ]);
  });

  it('adds nothing when the step already follows the routine', () => {
    expect(withAddedStepRoutine(WEEKEND_PLAN, 0, 'weekend').steps[0].routineIds).toEqual([
      'normal',
      'weekend',
    ]);
  });

  it('adds nothing once the step follows the most routines it may', () => {
    const routineIds = Array.from({ length: MAX_STEP_ROUTINES }, (_, index) => `r${index}`);
    const full: RoutineRotation = { startsOn: '2026-11-02', steps: [{ routineIds, weeks: 1 }] };

    expect(withAddedStepRoutine(full, 0, 'light').steps[0].routineIds).toEqual(routineIds);
  });
});

describe('withoutStepRoutine', () => {
  it('removes the routine at the slot', () => {
    expect(withoutStepRoutine(WEEKEND_PLAN, 1, 0).steps[1].routineIds).toEqual(['intense-weekend']);
  });

  it('keeps the last routine of a step', () => {
    expect(withoutStepRoutine(PLAN, 0, 0).steps[0].routineIds).toEqual(['normal']);
  });
});

describe('withStepWeeks', () => {
  it.each([
    [3, 3],
    [0, 1],
    [40, 12],
    [2.6, 3],
  ])('makes %d weeks into %d', (weeks, expected) => {
    expect(withStepWeeks(PLAN, 0, weeks).steps[0].weeks).toBe(expected);
  });
});

describe('withoutStep', () => {
  it('removes the step at the index', () => {
    expect(withoutStep(PLAN, 0).steps).toEqual([{ routineIds: ['light'], weeks: 1 }]);
  });
});

describe('withStart', () => {
  it('starts the cycle on the Monday of the chosen week', () => {
    expect(withStart(PLAN, '2026-11-18').startsOn).toBe('2026-11-16');
  });
});

describe('withoutRoutine', () => {
  it('drops every step a deleted routine alone followed', () => {
    expect(withoutRoutine(PLAN, 'normal').steps).toEqual([{ routineIds: ['light'], weeks: 1 }]);
  });

  it('keeps a step with the routines it still follows', () => {
    expect(withoutRoutine(WEEKEND_PLAN, 'normal').steps).toEqual([
      { routineIds: ['weekend'], weeks: 2 },
      { routineIds: ['intense', 'intense-weekend'], weeks: 1 },
    ]);
  });
});

describe('sameRotation', () => {
  it('sees an equal plan as the same', () => {
    expect(sameRotation(PLAN, { ...PLAN, steps: PLAN.steps.map((step) => ({ ...step })) })).toBe(
      true,
    );
  });

  it('sees a changed step or start as different', () => {
    expect([
      sameRotation(PLAN, withStepWeeks(PLAN, 1, 2)),
      sameRotation(PLAN, withStart(PLAN, '2026-11-09')),
    ]).toEqual([false, false]);
  });

  it('sees added or reordered routines of a step as different', () => {
    expect([
      sameRotation(PLAN, withAddedStepRoutine(PLAN, 0, 'weekend')),
      sameRotation(WEEKEND_PLAN, withStepRoutine(WEEKEND_PLAN, 0, 0, 'weekend')),
    ]).toEqual([false, false]);
  });

  it('ignores the start of two plans with no steps', () => {
    expect(sameRotation(NO_ROTATION, { startsOn: '2026-11-02', steps: [] })).toBe(true);
  });
});
