import { Task, isDated, occursOn, repeatLabel, tasksNotToday, tasksOfCategory } from './task';

const MONDAY = new Date(2026, 9, 26);
const TUESDAY = new Date(2026, 9, 27);

function task(changes: Partial<Task>): Task {
  return { id: 't1', title: 'Read', repeat: 'daily', days: [], ...changes };
}

describe('occursOn', () => {
  it('shows a daily task every day', () => {
    expect(occursOn(task({}), TUESDAY, '2026-10-27')).toBe(true);
  });

  it('shows a one-off task only on its date', () => {
    const callBank = task({ repeat: 'once', date: '2026-10-26' });

    expect(occursOn(callBank, MONDAY, '2026-10-26')).toBe(true);
    expect(occursOn(callBank, TUESDAY, '2026-10-27')).toBe(false);
  });

  it('shows a weekly task on its weekdays only', () => {
    const gym = task({ repeat: 'weekly', days: [0, 2, 4] });

    expect(occursOn(gym, MONDAY, '2026-10-26')).toBe(true);
    expect(occursOn(gym, TUESDAY, '2026-10-27')).toBe(false);
  });
});

describe('occursOn monthly and yearly', () => {
  function on(task: Task, year: number, month: number, day: number): boolean {
    const date = new Date(year, month - 1, day);
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return occursOn(task, date, iso);
  }

  it('shows a monthly task on its day of every month, from its start on', () => {
    const rent = task({ repeat: 'monthly', date: '2026-10-05' });

    expect([on(rent, 2026, 10, 5), on(rent, 2026, 11, 5), on(rent, 2027, 3, 5)]).toEqual([
      true,
      true,
      true,
    ]);
    expect([on(rent, 2026, 11, 6), on(rent, 2026, 9, 5)]).toEqual([false, false]);
  });

  it('moves a monthly task on the 31st to the last day of shorter months', () => {
    const report = task({ repeat: 'monthly', date: '2026-10-31' });

    expect([on(report, 2026, 11, 30), on(report, 2027, 2, 28), on(report, 2026, 12, 31)]).toEqual([
      true,
      true,
      true,
    ]);
    expect(on(report, 2026, 12, 30)).toBe(false);
  });

  it('shows a yearly task on its month and day only, Feb 29 falling on Feb 28', () => {
    const taxes = task({ repeat: 'yearly', date: '2026-04-30' });
    const leap = task({ repeat: 'yearly', date: '2028-02-29' });

    expect([on(taxes, 2027, 4, 30), on(taxes, 2027, 5, 30), on(taxes, 2025, 4, 30)]).toEqual([
      true,
      false,
      false,
    ]);
    expect([on(leap, 2029, 2, 28), on(leap, 2032, 2, 29), on(leap, 2032, 2, 28)]).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe('isDated', () => {
  it('ties one-time, monthly and yearly tasks to a date', () => {
    expect(
      ['once', 'daily', 'weekly', 'monthly', 'yearly'].map((repeat) =>
        isDated(repeat as Task['repeat']),
      ),
    ).toEqual([true, false, false, true, true]);
  });
});

describe('repeatLabel', () => {
  it('names the day a monthly or yearly task comes back on', () => {
    expect(repeatLabel(task({ repeat: 'monthly', date: '2026-10-05' }))).toBe(
      'Every month on day 5',
    );
    expect(repeatLabel(task({ repeat: 'yearly', date: '2026-10-30' }))).toBe(
      'Every year on Oct 30',
    );
  });

  it('names each kind of repeat', () => {
    expect(repeatLabel(task({}))).toBe('Every day');
    expect(repeatLabel(task({ repeat: 'weekly', days: [0, 2, 4] }))).toBe('Mon, Wed, Fri');
  });

  it('names the day of a one-time task, or "Today"', () => {
    const callBank = task({ repeat: 'once', date: '2026-10-30' });

    expect(repeatLabel(callBank, '2026-10-28')).toBe('Oct 30');
    expect(repeatLabel(callBank, '2026-10-30')).toBe('Today');
  });

  it('calls a weekly task on all seven days "Every day"', () => {
    expect(repeatLabel(task({ repeat: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] }))).toBe('Every day');
  });
});

describe('tasksNotToday', () => {
  const gymTueThu = task({ id: 'gym', title: 'Gym', repeat: 'weekly', days: [1, 3] });
  const mondayLinkedIn = task({ id: 'li', title: 'LinkedIn', repeat: 'weekly', days: [0] });
  const dentist = task({ id: 'dentist', title: 'Dentist', repeat: 'once', date: '2026-11-05' });
  const passport = task({ id: 'passport', title: 'Passport', repeat: 'once', date: '2026-10-30' });
  const taxes = task({ id: 'taxes', title: 'Taxes', repeat: 'once', date: '2026-10-01' });
  const invoice = task({ id: 'invoice', title: 'Invoice', repeat: 'once', date: '2026-10-20' });
  const everything = [gymTueThu, mondayLinkedIn, dentist, passport, taxes, invoice, task({})];

  // 2026-10-26 is a Monday.
  function ids(tasks: readonly Task[], day: Date, isoDay: string): string[] {
    return tasksNotToday(tasks, day, isoDay).map((item) => item.task.id);
  }

  it('leaves out what is due today, and a daily task is always due', () => {
    expect(ids(everything, MONDAY, '2026-10-26')).not.toContain('li');
    expect(ids(everything, MONDAY, '2026-10-26')).not.toContain('t1');
  });

  it('lists scheduled tasks soonest first, then repeating ones, then past ones latest first', () => {
    expect(ids(everything, MONDAY, '2026-10-26')).toEqual([
      'passport',
      'dentist',
      'gym',
      'invoice',
      'taxes',
    ]);
  });

  it('tags each task with where it sits', () => {
    const groups = tasksNotToday(everything, MONDAY, '2026-10-26').map((item) => item.group);

    expect(groups).toEqual(['scheduled', 'scheduled', 'repeating', 'past', 'past']);
  });

  it('moves a task between groups as the day changes', () => {
    expect(tasksNotToday([passport], MONDAY, '2026-10-26')[0].group).toBe('scheduled');
    expect(tasksNotToday([passport], new Date(2026, 9, 31), '2026-10-31')[0].group).toBe('past');
  });
});

describe('tasksOfCategory', () => {
  it('keeps only the tasks of the category, in their order', () => {
    const tasks = [
      task({ id: 'a', categoryId: 'diet' }),
      task({ id: 'b' }),
      task({ id: 'c', categoryId: 'study' }),
      task({ id: 'd', categoryId: 'diet' }),
    ];

    expect(tasksOfCategory(tasks, 'diet').map((item) => item.id)).toEqual(['a', 'd']);
  });
});
