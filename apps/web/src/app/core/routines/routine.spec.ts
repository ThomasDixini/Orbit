import {
  Routine,
  RoutineBlock,
  blockWeekdays,
  blocksInDayOrder,
  dailyMinutesByCategory,
  hourTicks,
  plannedMinutes,
  routineOnWeekday,
  scheduleIssues,
  sortBlocks,
  weekdaysLabel,
  weeklyMinutesByCategory,
} from './routine';
import { SAMPLE_ROUTINES } from './sample-routines';

const weekdays = SAMPLE_ROUTINES[0];
const WORK: RoutineBlock = { id: 'work', name: 'Work', start: '08:00', end: '12:00' };
/** Runs during work on purpose. */
const PODCAST: RoutineBlock = { id: 'podcast', name: 'Podcast', start: '09:00', end: '10:00' };
const SLEEP: RoutineBlock = { id: 'sleep', name: 'Sleep', start: '22:00', end: '06:00' };
const FULL_DAY: Routine = { ...weekdays, start: '00:00', end: '00:00', blocks: [] };

describe('sortBlocks', () => {
  it('orders blocks by start time', () => {
    const shuffled = [...weekdays.blocks].reverse();

    expect(sortBlocks(shuffled)[0].name).toBe('Work');
  });
});

describe('blocksInDayOrder', () => {
  const startsOf = (day: Pick<Routine, 'start' | 'end'>, starts: string[]): string[] => {
    const blocks = starts.map((start) => ({ id: start, name: start, start, end: start }));
    return blocksInDayOrder({ ...FULL_DAY, ...day, blocks }).map((block) => block.start);
  };

  it('orders blocks by start time', () => {
    const starts = startsOf({ start: '07:00', end: '23:00' }, ['15:00', '07:30', '10:00']);

    expect(starts).toEqual(['07:30', '10:00', '15:00']);
  });

  it('puts a block past midnight at the end of a day that runs late', () => {
    const starts = startsOf({ start: '18:00', end: '02:00' }, ['00:30', '19:00']);

    expect(starts).toEqual(['19:00', '00:30']);
  });

  it('keeps a block just before the day first and one after it last', () => {
    const starts = startsOf({ start: '07:00', end: '23:00' }, ['23:30', '12:00', '06:30']);

    expect(starts).toEqual(['06:30', '12:00', '23:30']);
  });
});

describe('scheduleIssues', () => {
  it('finds nothing in a clean routine', () => {
    expect(scheduleIssues(weekdays.blocks)).toEqual([]);
  });

  it('flags a block that starts and ends at the same time', () => {
    const blocks = [{ id: 'x', name: 'Lunch', start: '12:00', end: '12:00' }];

    expect(scheduleIssues(blocks)).toEqual(['"Lunch" starts and ends at the same time']);
  });

  it('accepts a block that runs past midnight', () => {
    expect(scheduleIssues([SLEEP])).toEqual([]);
  });

  it('accepts overlapping blocks, which can run side by side on purpose', () => {
    expect(scheduleIssues([WORK, PODCAST])).toEqual([]);
  });
});

describe('plannedMinutes', () => {
  it('sums the time covered by blocks', () => {
    expect(plannedMinutes(weekdays)).toBe(540);
  });

  it('ignores the part of a block outside the day', () => {
    const routine: Routine = { ...weekdays, end: '16:00' };

    expect(plannedMinutes(routine)).toBe(480);
  });

  it('counts overlapping time once', () => {
    const routine: Routine = { ...weekdays, blocks: [WORK, PODCAST] };

    expect(plannedMinutes(routine)).toBe(240);
  });

  // Regression: a block crossing midnight used to count as zero, so a full day never added up.
  it('fills a 24-hour day partitioned around a night of sleep', () => {
    const awake = { id: 'awake', name: 'Awake', start: '06:00', end: '22:00' };
    const routine: Routine = { ...FULL_DAY, blocks: [awake, SLEEP] };

    expect(plannedMinutes(routine)).toBe(24 * 60);
  });
});

describe('weeklyMinutesByCategory', () => {
  it('multiplies daily minutes by the number of days', () => {
    expect(weeklyMinutesByCategory(weekdays).get('study')).toBe(450);
  });

  it('skips blocks without category', () => {
    expect([...weeklyMinutesByCategory(weekdays).keys()]).toEqual(['study', 'networking']);
  });
});

describe('hourTicks', () => {
  it('places one tick per hour along the day', () => {
    expect(hourTicks({ start: '08:00', end: '10:00' })).toEqual([
      { label: '08:00', offset: 0 },
      { label: '09:00', offset: 50 },
      { label: '10:00', offset: 100 },
    ]);
  });

  it('labels a full day every 3 hours, ending at 24:00', () => {
    const ticks = hourTicks({ start: '00:00', end: '00:00' });

    expect(ticks.map((tick) => tick.label)).toEqual([
      '00:00',
      '03:00',
      '06:00',
      '09:00',
      '12:00',
      '15:00',
      '18:00',
      '21:00',
      '24:00',
    ]);
  });

  it('keeps hourly labels on a working day', () => {
    expect(hourTicks({ start: '08:00', end: '17:00' })).toHaveLength(10);
  });
});

describe('weekdaysLabel', () => {
  it('shows a contiguous run as a range', () => {
    expect(weekdaysLabel([0, 1, 2, 3, 4])).toBe('Mon–Fri');
  });

  it('lists scattered days', () => {
    expect(weekdaysLabel([4, 0])).toBe('Mon, Fri');
  });

  it('names a routine without days', () => {
    expect(weekdaysLabel([])).toBe('No days');
  });
});

describe('dailyMinutesByCategory', () => {
  it('totals each category over one day, largest first, leaving uncategorized blocks out', () => {
    expect(dailyMinutesByCategory(weekdays)).toEqual([
      ['networking', 120],
      ['study', 90],
    ]);
  });
});

describe('blocks with days of their own', () => {
  const drawing: RoutineBlock = {
    id: 'drawing',
    name: 'Drawing',
    start: '13:30',
    end: '14:30',
    categoryId: 'art',
    days: [0, 2, 4],
  };
  const routine: Routine = { ...weekdays, days: [0, 1, 2, 3, 4], blocks: [WORK, drawing] };

  it('runs on every day of the routine when it has none of its own', () => {
    expect(blockWeekdays(WORK, routine)).toEqual([0, 1, 2, 3, 4]);
  });

  it('runs only on its own days, and never on a day the routine does not run', () => {
    expect(blockWeekdays(drawing, routine)).toEqual([0, 2, 4]);
    expect(blockWeekdays({ ...drawing, days: [0, 6] }, routine)).toEqual([0]);
  });

  it('drops the block from the weekdays it does not run on', () => {
    expect(routineOnWeekday(routine, 1).blocks.map((block) => block.id)).toEqual(['work']);
    expect(routineOnWeekday(routine, 2).blocks.map((block) => block.id)).toEqual([
      'work',
      'drawing',
    ]);
  });

  it('is the same routine when no block has days of its own', () => {
    const plain: Routine = { ...routine, blocks: [WORK] };

    expect(routineOnWeekday(plain, 1)).toBe(plain);
  });

  it('counts the weekly minutes of a block by the days it runs on', () => {
    expect(weeklyMinutesByCategory(routine).get('art')).toBe(60 * 3);
  });
});
