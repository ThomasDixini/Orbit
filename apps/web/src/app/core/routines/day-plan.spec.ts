import { BlockOutcome, canAdvance, planDay } from './day-plan';
import { Routine } from './routine';

const EVENING: Routine = {
  id: 'evening',
  name: 'Evening',
  days: [0],
  start: '18:00',
  end: '23:00',
  blocks: [
    { id: 'gym', name: 'Gym', start: '18:00', end: '19:00' },
    { id: 'project', name: 'Side project', start: '20:00', end: '21:30' },
    { id: 'guitar', name: 'Guitar', start: '21:30', end: '22:15' },
    { id: 'read', name: 'Reading', start: '22:15', end: '23:00' },
  ],
};

function outcome(blockId: string, at: string, kind: 'done' | 'skipped' = 'done'): BlockOutcome {
  return { routineId: 'evening', blockId, outcome: kind, at };
}

function times(routine: Routine): string[] {
  return routine.blocks.map((block) => `${block.id} ${block.start}-${block.end}`);
}

describe('planDay', () => {
  it('leaves the day as planned without outcomes', () => {
    expect(planDay(EVENING, []).routine).toEqual(EVENING);
  });

  it('ends a block early and moves the rest of the day earlier by the time saved', () => {
    const { routine } = planDay(EVENING, [outcome('project', '20:40')]);

    expect(times(routine)).toEqual([
      'gym 18:00-19:00',
      'project 20:00-20:40',
      'guitar 20:40-21:25',
      'read 21:25-22:10',
    ]);
  });

  it('keeps blocks that came before the completed one in place', () => {
    const { routine } = planDay(EVENING, [outcome('guitar', '21:40')]);

    expect(times(routine).slice(0, 2)).toEqual(['gym 18:00-19:00', 'project 20:00-21:30']);
  });

  it('adds up the savings of several outcomes in the order they happened', () => {
    const { routine } = planDay(EVENING, [outcome('guitar', '20:50'), outcome('project', '20:40')]);

    expect(times(routine).slice(2)).toEqual(['guitar 20:40-20:50', 'read 20:50-21:35']);
  });

  it('keeps the planned length of the blocks that ended', () => {
    const { plannedLengths } = planDay(EVENING, [outcome('project', '20:40')]);

    expect([...plannedLengths]).toEqual([['project', 90]]);
  });

  it('remembers how each block ended', () => {
    const { outcomes } = planDay(EVENING, [outcome('project', '20:40', 'skipped')]);

    expect(outcomes.get('project')).toBe('skipped');
    expect(outcomes.has('gym')).toBe(false);
  });

  it('does not move overlapping blocks that were already running', () => {
    const withPodcast: Routine = {
      ...EVENING,
      blocks: [...EVENING.blocks, { id: 'podcast', name: 'Podcast', start: '20:30', end: '21:00' }],
    };

    const { routine } = planDay(withPodcast, [outcome('project', '20:40')]);

    expect(times(routine).at(-1)).toBe('podcast 20:30-21:00');
  });

  it('ignores outcomes of other routines and unknown blocks', () => {
    const others = [
      { ...outcome('project', '20:40'), routineId: 'weekend' },
      outcome('gone', '20:40'),
    ];

    expect(planDay(EVENING, others).routine).toEqual(EVENING);
  });

  it('works across midnight', () => {
    const night: Routine = {
      ...EVENING,
      start: '22:00',
      end: '06:00',
      blocks: [
        { id: 'shift', name: 'Shift', start: '22:00', end: '02:00' },
        { id: 'rest', name: 'Rest', start: '02:00', end: '06:00' },
      ],
    };

    const { routine } = planDay(night, [{ ...outcome('shift', '01:30'), routineId: 'evening' }]);

    expect(times(routine)).toEqual(['shift 22:00-01:30', 'rest 01:30-05:30']);
  });
});

describe('planDay with extensions', () => {
  const block = (id: string, start: string, end: string) => ({ id, name: id, start, end });
  const routine = {
    id: 'day',
    name: 'Day',
    days: [0],
    start: '13:00',
    end: '17:00',
    blocks: [
      block('study', '13:30', '15:00'),
      block('call', '15:00', '15:30'),
      block('podcast', '14:00', '14:30'),
      block('walk', '16:00', '16:30'),
    ],
  };
  const extension = (minutes: number, blockId = 'study') => ({
    routineId: 'day',
    blockId,
    minutes,
  });
  const done = (at: string) => ({
    routineId: 'day',
    blockId: 'study',
    outcome: 'done' as const,
    at,
  });
  const ranges = (plan: ReturnType<typeof planDay>) =>
    plan.routine.blocks.map((each) => `${each.start}-${each.end}`);

  it('pushes only the blocks the extra time reaches into', () => {
    const plan = planDay(routine, [], [extension(30)]);

    expect(ranges(plan)).toEqual(['13:30-15:30', '15:30-16:00', '14:00-14:30', '16:00-16:30']);
  });

  it('carries the push on to the next block once free time runs out', () => {
    const plan = planDay(routine, [], [extension(75)]);

    expect(ranges(plan)).toEqual(['13:30-16:15', '16:15-16:45', '14:00-14:30', '16:45-17:15']);
    expect(plan.routine.end).toBe('17:15');
  });

  it.each([
    { at: '14:45', expected: ['13:30-14:45', '14:45-15:15'], minutes: undefined },
    { at: '15:00', expected: ['13:30-15:00', '15:00-15:30'], minutes: undefined },
    { at: '15:20', expected: ['13:30-15:20', '15:20-15:50'], minutes: 20 },
  ])('keeps only the extra time used when done at $at', ({ at, expected, minutes }) => {
    const plan = planDay(routine, [done(at)], [extension(30)]);

    expect([ranges(plan).slice(0, 2), plan.extensions.get('study')]).toEqual([expected, minutes]);
  });

  it('ignores an extension of another routine or of a block that is gone', () => {
    const plan = planDay(
      routine,
      [],
      [extension(30, 'gone'), { ...extension(30), routineId: 'x' }],
    );

    expect([ranges(plan)[0], plan.extensions.size]).toEqual(['13:30-15:00', 0]);
  });
});

describe('planDay with advances', () => {
  const advance = (blockId: string, minutes: number) => ({
    routineId: 'evening',
    blockId,
    minutes,
  });

  it('moves a block earlier, keeping its length and ending the one before it sooner', () => {
    const { routine, advances } = planDay(EVENING, [], [], [advance('guitar', 30)]);

    expect(times(routine)).toEqual([
      'gym 18:00-19:00',
      'project 20:00-21:00',
      'guitar 21:00-21:45',
      'read 22:15-23:00',
    ]);
    expect([...advances]).toEqual([['guitar', 30]]);
  });

  it('never moves a block before the day starts', () => {
    const { routine, advances } = planDay(EVENING, [], [], [advance('gym', 30)]);

    expect([times(routine)[0], advances.size]).toEqual(['gym 18:00-19:00', 0]);
  });

  it('extends an advanced block from its new end', () => {
    const extension = { routineId: 'evening', blockId: 'project', minutes: 15 };

    const { routine } = planDay(EVENING, [], [extension], [advance('project', 30)]);

    expect(times(routine)[1]).toBe('project 19:30-21:15');
  });

  it('still moves an advanced block earlier when the one planned before it ends early', () => {
    const { routine } = planDay(
      EVENING,
      [outcome('project', '21:00')],
      [],
      [advance('guitar', 15)],
    );

    expect(times(routine).slice(1)).toEqual([
      'project 20:00-21:00',
      'guitar 21:00-21:45',
      'read 22:00-22:45',
    ]);
  });

  it('saves nothing when the shortened block is completed at its new end', () => {
    const { routine } = planDay(
      EVENING,
      [outcome('project', '21:15')],
      [],
      [advance('guitar', 15)],
    );

    expect(times(routine).slice(2)).toEqual(['guitar 21:15-22:00', 'read 22:15-23:00']);
  });

  it('saves time from the new end when the advanced block is completed', () => {
    const { routine } = planDay(EVENING, [outcome('guitar', '21:45')], [], [advance('guitar', 15)]);

    expect(times(routine).slice(2)).toEqual(['guitar 21:15-21:45', 'read 22:00-22:45']);
  });

  it('pushes the advanced block when the shortened one before it is extended', () => {
    const extension = { routineId: 'evening', blockId: 'project', minutes: 15 };

    const { routine } = planDay(EVENING, [], [extension], [advance('guitar', 15)]);

    expect(times(routine).slice(1, 3)).toEqual(['project 20:00-21:30', 'guitar 21:30-22:15']);
  });

  it('keeps blocks that were planned to overlap overlapping', () => {
    const podcast = { id: 'podcast', name: 'Podcast', start: '20:30', end: '21:00' };
    const day = { ...EVENING, blocks: [...EVENING.blocks, podcast] };

    const { routine } = planDay(day, [], [], [advance('podcast', 15)]);

    expect(times(routine)).toContain('project 20:00-21:30');
  });

  it('ignores the advances of another routine', () => {
    const other = { routineId: 'weekend', blockId: 'guitar', minutes: 30 };

    expect(planDay(EVENING, [], [], [other]).routine).toEqual(EVENING);
  });
});

describe('canAdvance', () => {
  const [gym, project, guitar] = EVENING.blocks;

  it('stops at the start of the day', () => {
    expect([canAdvance(gym, EVENING, 0), canAdvance(project, EVENING, 0)]).toEqual([false, true]);
  });

  it('leaves the block before it at least a step long', () => {
    const short = { ...project, start: '21:15' };
    const day = { ...EVENING, blocks: [gym, short, guitar] };

    expect(canAdvance(guitar, day, 0)).toBe(false);
  });

  it('stops at the most the API accepts', () => {
    expect(canAdvance(guitar, EVENING, 240)).toBe(false);
  });
});
