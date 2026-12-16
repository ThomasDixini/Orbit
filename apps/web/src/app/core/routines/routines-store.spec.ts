import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, Subject, of } from 'rxjs';
import { Clock } from '../calendar/clock';
import { FixedClock } from '../calendar/fixed-clock';
import { Category } from './category';
import { Goal, GoalChanges } from './goal';
import { FakeRoutineRotationGateway } from './fake-routine-rotation-gateway';
import { Routine } from './routine';
import {
  FakeCategoriesGateway,
  FakeGoalsGateway,
  FakeRoutinesGateway,
  provideFakeRoutinesGateways,
} from './fake-routines-gateways';
import { RoutinesStore } from './routines-store';

/** Records reported errors instead of logging them. */
class RecordingErrorHandler extends ErrorHandler {
  readonly errors: unknown[] = [];

  override handleError(error: unknown): void {
    this.errors.push(error);
  }
}

/** A clock a test can move, like a page left open while the day changes. */
class MovableClock extends Clock {
  constructor(public moment: Date) {
    super();
  }

  override now(): Date {
    return new Date(this.moment);
  }
}

/** Creating a goal never answers, as while the API is slow. */
class SlowCreateGoalsGateway extends FakeGoalsGateway {
  override create(): Observable<Goal> {
    return NEVER;
  }
}

/** Answers creations with the normalized category the API would store. */
class NormalizingCategoriesGateway extends FakeCategoriesGateway {
  override create(category: Category): Observable<Category> {
    return of({ ...category, name: category.name.trim(), color: category.color.toUpperCase() });
  }
}

/** Edits and deletions that stay open until a test answers them, to play out slow or late replies. */
class ControlledGoalsGateway extends FakeGoalsGateway {
  readonly pendingUpdates: Subject<Goal>[] = [];
  readonly pendingDeletes: Subject<void>[] = [];

  override update(goalId: string, changes: GoalChanges): Observable<Goal> {
    this.updated.push({ goalId, changes });
    const reply = new Subject<Goal>();
    this.pendingUpdates.push(reply);
    return reply;
  }

  override delete(goalId: string, isoDay: string): Observable<void> {
    this.deleted.push(goalId);
    this.deletedOn.push(isoDay);
    const reply = new Subject<void>();
    this.pendingDeletes.push(reply);
    return reply;
  }
}

/** Deletions that stay open until a test answers them. */
class ControlledDeleteRoutinesGateway extends FakeRoutinesGateway {
  readonly pendingDeletes: Subject<void>[] = [];

  override delete(routineId: string): Observable<void> {
    this.deleted.push(routineId);
    const reply = new Subject<void>();
    this.pendingDeletes.push(reply);
    return reply;
  }
}

/** Creations that stay open until a test answers them, as over a slow phone connection. */
class ControlledCreateCategoriesGateway extends FakeCategoriesGateway {
  readonly pendingCreates: Subject<Category>[] = [];

  override create(category: Category): Observable<Category> {
    this.saved.push(category);
    const reply = new Subject<Category>();
    this.pendingCreates.push(reply);
    return reply;
  }
}

/** Deletions that stay open until a test answers them. */
class ControlledDeleteCategoriesGateway extends FakeCategoriesGateway {
  readonly pendingDeletes: Subject<void>[] = [];

  override delete(categoryId: string): Observable<void> {
    this.deleted.push(categoryId);
    const reply = new Subject<void>();
    this.pendingDeletes.push(reply);
    return reply;
  }
}

function goalIds(store: RoutinesStore): string[] {
  return store.goals().map((goal) => goal.id);
}

function titleOf(store: RoutinesStore, goalId: string): string | undefined {
  return store.goals().find((goal) => goal.id === goalId)?.title;
}

interface StoreSetup {
  readonly store: RoutinesStore;
  readonly categories: FakeCategoriesGateway;
  readonly goals: FakeGoalsGateway;
  readonly routines: FakeRoutinesGateway;
  readonly errors: RecordingErrorHandler;
}

function createStore(
  categories = new FakeCategoriesGateway(),
  goals = new FakeGoalsGateway(),
  routines = new FakeRoutinesGateway(),
  clock: Clock = new FixedClock(new Date(2026, 9, 26, 9, 0)),
): StoreSetup {
  const errors = new RecordingErrorHandler();
  TestBed.configureTestingModule({
    providers: [
      ...provideFakeRoutinesGateways(categories, goals, routines),
      { provide: Clock, useValue: clock },
      { provide: ErrorHandler, useValue: errors },
    ],
  });
  return { store: TestBed.inject(RoutinesStore), categories, goals, routines, errors };
}

describe('RoutinesStore', () => {
  it('loads categories and goals from the gateways', () => {
    const { store } = createStore();

    expect(store.categories().map((category) => category.id)).toEqual([
      'study',
      'networking',
      'reading',
      'exercise',
    ]);
    expect(store.goals()).toHaveLength(7);
    expect(store.isLoaded()).toBe(true);
  });

  it('reports a failed load and stays not loaded', () => {
    const categories = new FakeCategoriesGateway();
    categories.failure = new Error('offline');

    const { store, errors } = createStore(categories);

    expect(store.isLoaded()).toBe(false);
    expect(errors.errors).toEqual([categories.failure]);
  });

  it('loads the goals for the period around today', () => {
    const { goals } = createStore();

    expect(goals.listedDays).toEqual(['2026-10-26']);
  });

  it('marks an objective achieved today and shows it as done', () => {
    const { store, goals } = createStore();

    store.setAchieved('g2', true);

    expect(goals.achievements).toEqual([{ goalId: 'g2', isoDay: '2026-10-26', isAchieved: true }]);
    expect(store.goals().find((goal) => goal.id === 'g2')).toMatchObject({
      achievedOn: '2026-10-26',
      done: 12,
    });
  });

  it('takes the achieved mark back', () => {
    const { store } = createStore();

    store.setAchieved('g6', false);

    const goal = store.goals().find((current) => current.id === 'g6');
    expect([goal?.achievedOn, goal?.done]).toEqual([undefined, 0]);
  });

  it('puts the objective back as it was when marking it fails', () => {
    const { store, goals, errors } = createStore();
    goals.failure = new Error('offline');

    store.setAchieved('g2', true);

    expect(store.goals().find((goal) => goal.id === 'g2')?.achievedOn).toBeUndefined();
    expect(errors.errors).toEqual([goals.failure]);
  });

  it('never marks a frequency goal or an unknown one', () => {
    const { store, goals } = createStore();

    store.setAchieved('g1', true);
    store.setAchieved('missing', true);

    expect(goals.achievements).toEqual([]);
  });

  it('edits a goal and keeps its type and category', () => {
    const { store, goals } = createStore();
    const changes = {
      title: 'Study C# 2x',
      period: 'monthly',
      target: 2,
    } as const;

    store.updateGoal('g1', changes);

    expect(store.goals().find((goal) => goal.id === 'g1')).toMatchObject({
      ...changes,
      type: 'frequency',
      categoryId: 'study',
      done: 3,
    });
    expect(goals.updated).toEqual([{ goalId: 'g1', changes }]);
  });

  it('puts the goal back as it was when editing it fails', () => {
    const { store, goals } = createStore();
    goals.failure = new Error('offline');

    store.updateGoal('g1', { title: 'Renamed', period: 'weekly', target: 5 });

    expect(store.goals().find((goal) => goal.id === 'g1')?.title).toBe('Study C# 5x a week');
  });

  it('deletes a goal through the gateway', () => {
    const { store, goals } = createStore();

    store.deleteGoal('g3');

    expect(goalIds(store)).not.toContain('g3');
    expect(goals.deleted).toEqual(['g3']);
    expect(goals.deletedOn).toEqual(['2026-10-26']);
  });

  it('puts a goal back in its place when deleting it fails', () => {
    const { store, goals, errors } = createStore();
    goals.failure = new Error('offline');

    store.deleteGoal('g4');

    expect(goalIds(store)).toEqual(['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7']);
    expect(errors.errors).toEqual([goals.failure]);
  });

  it('follows the day when a page is left open: marks and reloads use the new day', () => {
    const sunday = new MovableClock(new Date(2026, 10, 1, 23, 50));
    const { store, goals } = createStore(undefined, undefined, undefined, sunday);
    store.setAchieved('g2', true);

    sunday.moment = new Date(2026, 10, 2, 0, 10);
    store.setAchieved('g2', false);
    store.refreshGoals();

    expect(goals.achievements.map((entry) => entry.isoDay)).toEqual(['2026-11-01', '2026-11-02']);
    expect(goals.listedDays).toEqual(['2026-11-01', '2026-11-02']);
  });

  it('reloads the goals once the clock moved to another day', () => {
    const sunday = new MovableClock(new Date(2026, 10, 1, 23, 50));
    const { store, goals } = createStore(undefined, undefined, undefined, sunday);

    sunday.moment = new Date(2026, 10, 2, 0, 10);
    store.followClock();

    expect(goals.listedDays).toEqual(['2026-11-01', '2026-11-02']);
  });

  it('does not reload the goals within the same day', () => {
    const clock = new MovableClock(new Date(2026, 10, 1, 9, 0));
    const { store, goals } = createStore(undefined, undefined, undefined, clock);

    clock.moment = new Date(2026, 10, 1, 18, 0);
    store.followClock();

    expect(goals.listedDays).toEqual(['2026-11-01']);
  });

  it('keeps a goal that is still being created when the reload answers without it', () => {
    const { store } = createStore(undefined, new SlowCreateGoalsGateway());
    const goal = store.addGoal({
      categoryId: 'study',
      title: 'Read the docs',
      type: 'frequency',
      period: 'weekly',
      target: 2,
    });

    store.refreshGoals();

    expect(store.goals().map((current) => current.id)).toContain(goal.id);
  });

  it('updates the progress of the goals it already has from a reload', () => {
    const { store, goals } = createStore();
    goals.setDone('g1', 4);

    store.refreshGoals();

    expect(store.goals().find((goal) => goal.id === 'g1')?.done).toBe(4);
  });

  it('reloads the goals when asked, for after a block counted', () => {
    const { store, goals } = createStore();

    store.refreshGoals();

    expect(goals.listedDays).toEqual(['2026-10-26', '2026-10-26']);
    expect(store.goals()).toHaveLength(7);
  });

  it('adds a goal with no progress and saves it', () => {
    const { store, goals } = createStore();

    const goal = store.addGoal({
      categoryId: 'study',
      title: 'Read the docs',
      type: 'frequency',
      period: 'weekly',
      target: 2,
    });

    expect(store.goals().at(-1)).toEqual({ ...goal, done: 0 });
    expect(goals.saved).toEqual([goal]);
  });

  it('drops a goal the gateway rejects', () => {
    const { store, goals } = createStore();
    goals.failure = new Error('offline');

    store.addGoal({
      categoryId: 'study',
      title: 'X',
      type: 'frequency',
      period: 'daily',
      target: 1,
    });

    expect(store.goals()).toHaveLength(7);
  });

  it('adds a category with a fresh id and saves it', () => {
    const { store, categories } = createStore();

    const category = store.addCategory('Languages', '#86EFAC');

    expect(category.id).toBe('id-1');
    expect(store.categories().at(-1)).toEqual(category);
    expect(categories.saved).toEqual([category]);
  });

  it('keeps the version of the category the gateway stored', () => {
    const { store } = createStore(new NormalizingCategoriesGateway());

    store.addCategory(' Languages ', '#86efac');

    expect(store.categories().at(-1)).toMatchObject({ name: 'Languages', color: '#86EFAC' });
  });

  it('drops a category the gateway rejects', () => {
    const { store, categories, errors } = createStore();
    categories.failure = new Error('offline');

    store.addCategory('Languages', '#86EFAC');

    expect(store.categories()).toHaveLength(4);
    expect(errors.errors).toEqual([categories.failure]);
  });

  it('renames and recolors a category and saves it', () => {
    const { store, categories } = createStore();

    store.updateCategory('study', 'Learning', '#F0ABFC');

    const expected = { id: 'study', name: 'Learning', color: '#F0ABFC' };
    expect(store.categories()[0]).toEqual(expected);
    expect(categories.updated).toEqual([expected]);
  });

  it('puts a category back when the gateway rejects its edit', () => {
    const { store, categories, errors } = createStore();
    categories.failure = new Error('offline');

    store.updateCategory('study', 'Learning', '#F0ABFC');

    expect(store.categories()[0].name).toBe('Study');
    expect(errors.errors).toEqual([categories.failure]);
  });

  it('deletes a category with its goals and detaches its routine blocks', () => {
    const { store, categories } = createStore();

    store.deleteCategory('study');

    expect(categories.deleted).toEqual(['study']);
    expect(store.categories().map((category) => category.id)).not.toContain('study');
    expect(store.goals().some((goal) => goal.categoryId === 'study')).toBe(false);
    const blocks = store.routines().flatMap((routine) => routine.blocks);
    expect(blocks.some((block) => block.categoryId === 'study')).toBe(false);
    expect(blocks.some((block) => block.id === 'csharp')).toBe(true);
  });

  it('brings everything back when the gateway rejects a category deletion', () => {
    const { store, categories, errors } = createStore();
    const goalsBefore = store.goals();
    const routinesBefore = store.routines();
    categories.failure = new Error('offline');

    store.deleteCategory('study');

    expect(store.categories()).toHaveLength(4);
    expect(store.goals()).toEqual(goalsBefore);
    expect(store.routines()).toEqual(routinesBefore);
    expect(errors.errors).toEqual([categories.failure]);
  });

  it('loads routines from the gateway', () => {
    const { store } = createStore();

    expect(store.routines().map((routine) => routine.id)).toEqual(['weekdays', 'weekend']);
  });

  it('stays not loaded when routines fail to load', () => {
    const routines = new FakeRoutinesGateway();
    routines.failure = new Error('offline');

    const { store, errors } = createStore(undefined, undefined, routines);

    expect(store.isLoaded()).toBe(false);
    expect(errors.errors).toEqual([routines.failure]);
  });

  it('says the load failed, so a page can offer to try again', () => {
    const routines = new FakeRoutinesGateway();
    routines.failure = new Error('offline');

    const { store } = createStore(undefined, undefined, routines);

    expect(store.hasLoadFailed()).toBe(true);
  });

  // Regression: a failed first load left every page loading for good.
  it('loads what was missing when asked to try again, and only that', () => {
    const routines = new FakeRoutinesGateway();
    routines.failure = new Error('offline');
    const { store, goals } = createStore(undefined, undefined, routines);
    routines.failure = undefined;

    store.reload();

    expect([store.isLoaded(), store.hasLoadFailed()]).toEqual([true, false]);
    expect(goals.listedDays).toHaveLength(1);
  });

  it('saves an edited routine through the gateway', async () => {
    const { store, routines } = createStore();
    const edited = { ...store.routines()[0], end: '18:00' };

    const isSaved = await store.saveRoutine(edited);

    expect(isSaved).toBe(true);
    expect(store.routines()[0].end).toBe('18:00');
    expect(routines.saved).toEqual([edited]);
  });

  it('restores the routine when the gateway rejects it', async () => {
    const { store, routines, errors } = createStore();
    routines.failure = new Error('offline');

    const isSaved = await store.saveRoutine({ ...store.routines()[0], end: '18:00' });

    expect(isSaved).toBe(false);
    expect(store.routines()[0].end).toBe('17:00');
    expect(errors.errors).toEqual([routines.failure]);
  });

  it('adds a new routine after the loaded ones and saves it', async () => {
    const { store, routines } = createStore();
    const night = { ...store.routines()[0], id: 'night', name: 'Night shift' };

    const isSaved = await store.saveRoutine(night);

    expect(isSaved).toBe(true);
    expect(store.routines().map((routine) => routine.id)).toEqual(['weekdays', 'weekend', 'night']);
    expect(routines.saved).toEqual([night]);
  });

  it('deletes a routine through the gateway', async () => {
    const { store, routines } = createStore();

    const isDeleted = await store.deleteRoutine('weekdays');

    expect(isDeleted).toBe(true);
    expect(store.routines().map((routine) => routine.id)).toEqual(['weekend']);
    expect(routines.deleted).toEqual(['weekdays']);
  });

  it('puts a routine back in its place when deleting it fails', async () => {
    const { store, routines, errors } = createStore();
    routines.failure = new Error('offline');

    const isDeleted = await store.deleteRoutine('weekdays');

    expect(isDeleted).toBe(false);
    expect(store.routines().map((routine) => routine.id)).toEqual(['weekdays', 'weekend']);
    expect(errors.errors).toEqual([routines.failure]);
  });

  it('drops a new routine the gateway rejects', async () => {
    const { store, routines } = createStore();
    routines.failure = new Error('offline');

    await store.saveRoutine({ ...store.routines()[0], id: 'night' });

    expect(store.routines().map((routine) => routine.id)).toEqual(['weekdays', 'weekend']);
  });

  describe('while requests are in flight', () => {
    const RENAME_FIRST = { title: 'First edit', period: 'weekly', target: 5 } as const;
    const RENAME_SECOND = { title: 'Second edit', period: 'weekly', target: 5 } as const;
    const READ_DOCS = {
      categoryId: 'study',
      title: 'Read the docs',
      type: 'frequency',
      period: 'weekly',
      target: 2,
    } as const;

    function editedGoal(changes: GoalChanges): Goal {
      const sample = new FakeGoalsGateway();
      let goal: Goal | undefined;
      sample.update('g1', changes).subscribe((saved) => (goal = saved));
      if (goal === undefined) throw new Error('Expected the sample goal g1, found none');
      return goal;
    }

    it('shows an edit right away, before the gateway answers', () => {
      const { store } = createStore(undefined, new ControlledGoalsGateway());

      store.updateGoal('g1', RENAME_FIRST);

      expect(titleOf(store, 'g1')).toBe('First edit');
    });

    it('does not let a slow answer to an earlier edit overwrite a newer one', () => {
      const goals = new ControlledGoalsGateway();
      const { store } = createStore(undefined, goals);
      store.updateGoal('g1', RENAME_FIRST);
      store.updateGoal('g1', RENAME_SECOND);

      goals.pendingUpdates[1].next(editedGoal(RENAME_SECOND));
      goals.pendingUpdates[0].next(editedGoal(RENAME_FIRST));

      expect(titleOf(store, 'g1')).toBe('Second edit');
    });

    // Regression: rolling back a failed edit put the old goal back over a newer edit that had worked.
    it('does not undo a newer edit when an older one fails', () => {
      const goals = new ControlledGoalsGateway();
      const { store } = createStore(undefined, goals);
      store.updateGoal('g1', RENAME_FIRST);
      store.updateGoal('g1', RENAME_SECOND);

      goals.pendingUpdates[1].next(editedGoal(RENAME_SECOND));
      goals.pendingUpdates[0].error(new Error('offline'));

      expect(titleOf(store, 'g1')).toBe('Second edit');
    });

    // Regression: a failed deletion put back a copy of the whole list, dropping what was added meanwhile.
    it('keeps a goal added while a deletion was pending when that deletion fails', () => {
      const goals = new ControlledGoalsGateway();
      const { store } = createStore(undefined, goals);
      store.deleteGoal('g3');
      const added = store.addGoal(READ_DOCS);

      goals.pendingDeletes[0].error(new Error('offline'));

      expect(goalIds(store)).toEqual(['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', added.id]);
    });

    it('keeps another goal deleted meanwhile out when an earlier deletion fails', () => {
      const goals = new ControlledGoalsGateway();
      const { store } = createStore(undefined, goals);
      store.deleteGoal('g3');
      store.deleteGoal('g5');
      goals.pendingDeletes[1].next();

      goals.pendingDeletes[0].error(new Error('offline'));

      expect(goalIds(store)).toEqual(['g1', 'g2', 'g3', 'g4', 'g6', 'g7']);
    });

    it('keeps a routine saved while a deletion was pending when that deletion fails', async () => {
      const routines = new ControlledDeleteRoutinesGateway();
      const { store } = createStore(undefined, undefined, routines);
      const night: Routine = { ...store.routines()[0], id: 'night', name: 'Night shift', days: [] };
      const deleted = store.deleteRoutine('weekend');
      await store.saveRoutine(night);

      routines.pendingDeletes[0].error(new Error('offline'));

      expect(await deleted).toBe(false);
      expect(store.routines().map((routine) => routine.id)).toEqual([
        'weekdays',
        'weekend',
        'night',
      ]);
    });

    it('keeps a goal added while a category deletion was pending when that deletion fails', async () => {
      const categories = new ControlledDeleteCategoriesGateway();
      const { store } = createStore(categories);
      const deleted = store.deleteCategory('study');
      const added = store.addGoal({ ...READ_DOCS, categoryId: 'reading' });

      categories.pendingDeletes[0].error(new Error('offline'));

      expect(await deleted).toBe(false);
      expect(goalIds(store)).toEqual(['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', added.id]);
      expect(store.categories().map((category) => category.id)).toContain('study');
    });

    it('gives the blocks their category back when a category deletion fails', () => {
      const categories = new ControlledDeleteCategoriesGateway();
      const { store } = createStore(categories);
      store.deleteCategory('study');

      categories.pendingDeletes[0].error(new Error('offline'));

      const csharp = store.routines()[0].blocks.find((block) => block.id === 'csharp');
      expect(csharp?.categoryId).toBe('study');
    });

    it('resolves a category deletion that went through to true', async () => {
      const categories = new ControlledDeleteCategoriesGateway();
      const { store } = createStore(categories);
      const deleted = store.deleteCategory('study');

      categories.pendingDeletes[0].next();

      expect(await deleted).toBe(true);
    });

    // Regression: the goal's request could reach the API before its category's and be refused with 404.
    it('sends a goal of a new category only once the category is saved', () => {
      const categories = new ControlledCreateCategoriesGateway();
      const { store, goals } = createStore(categories);
      const category = store.addCategory('Languages', '#86EFAC');
      store.addGoal({ ...READ_DOCS, categoryId: category.id });
      expect(goals.saved).toEqual([]);

      categories.pendingCreates[0].next(category);
      categories.pendingCreates[0].complete();

      expect(goals.saved.map((goal) => goal.title)).toEqual(['Read the docs']);
    });

    it('saves a routine with a block of a new category only once the category is saved', async () => {
      const categories = new ControlledCreateCategoriesGateway();
      const { store, routines } = createStore(categories);
      const category = store.addCategory('Languages', '#86EFAC');
      const weekdays = store.routines()[0];
      const block = { ...weekdays.blocks[0], categoryId: category.id };
      const saved = store.saveRoutine({ ...weekdays, blocks: [block] });
      expect(routines.saved).toEqual([]);

      categories.pendingCreates[0].next(category);
      categories.pendingCreates[0].complete();

      expect(await saved).toBe(true);
      expect(routines.saved).toHaveLength(1);
    });

    it('puts the routine back, unsent, when its new category could not be saved', async () => {
      const categories = new ControlledCreateCategoriesGateway();
      const { store, routines } = createStore(categories);
      const category = store.addCategory('Languages', '#86EFAC');
      const weekdays = store.routines()[0];
      const saved = store.saveRoutine({
        ...weekdays,
        blocks: [{ ...weekdays.blocks[0], categoryId: category.id }],
      });

      categories.pendingCreates[0].error(new Error('offline'));

      expect(await saved).toBe(false);
      expect(routines.saved).toEqual([]);
      expect(store.routines()[0]).toEqual(weekdays);
    });

    it('drops a goal of a new category whose saving failed, without sending it', () => {
      const categories = new ControlledCreateCategoriesGateway();
      const { store, goals, errors } = createStore(categories);
      const category = store.addCategory('Languages', '#86EFAC');
      const goal = store.addGoal({ ...READ_DOCS, categoryId: category.id });

      categories.pendingCreates[0].error(new Error('offline'));

      expect(goals.saved).toEqual([]);
      expect(goalIds(store)).not.toContain(goal.id);
      expect(errors.errors).toHaveLength(1);
    });

    it('saves a new category once, however many goals wait for it', () => {
      const categories = new ControlledCreateCategoriesGateway();
      const { store } = createStore(categories);
      const category = store.addCategory('Languages', '#86EFAC');

      store.addGoal({ ...READ_DOCS, categoryId: category.id });
      store.addGoal({ ...READ_DOCS, title: 'Speak daily', categoryId: category.id });

      expect(categories.saved).toHaveLength(1);
    });
  });

  it('sums weekly minutes of a category across routines', () => {
    expect(createStore().store.weeklyMinutes('networking')).toBe(600);
  });

  it('averages the weekly minutes of a routine the rotation follows only some weeks', () => {
    const rotation = new FakeRoutineRotationGateway({
      startsOn: '2026-10-26',
      steps: [
        { routineIds: ['weekdays'], weeks: 1 },
        { routineIds: ['weekend'], weeks: 1 },
      ],
    });
    TestBed.configureTestingModule({
      providers: [
        ...provideFakeRoutinesGateways(
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          rotation,
        ),
        { provide: Clock, useValue: new FixedClock(new Date(2026, 9, 26, 9, 0)) },
      ],
    });

    expect(TestBed.inject(RoutinesStore).weeklyMinutes('networking')).toBe(300);
  });

  it('gives the goals of this week the target of the kind of week the rotation is in', () => {
    const drawing: Goal = {
      id: 'draw',
      categoryId: 'study',
      title: 'Draw',
      type: 'frequency',
      period: 'weekly',
      done: 0,
      target: 3,
      weekTargets: [{ routineId: 'weekend', target: 0 }],
    };
    const rotation = new FakeRoutineRotationGateway({
      startsOn: '2026-10-19',
      steps: [
        { routineIds: ['weekdays'], weeks: 1 },
        { routineIds: ['weekend'], weeks: 1 },
      ],
    });
    TestBed.configureTestingModule({
      providers: [
        ...provideFakeRoutinesGateways(
          undefined,
          new FakeGoalsGateway([drawing]),
          undefined,
          undefined,
          undefined,
          rotation,
        ),
        { provide: Clock, useValue: new FixedClock(new Date(2026, 9, 26, 9, 0)) },
      ],
    });
    const store = TestBed.inject(RoutinesStore);

    expect([store.goalsThisWeek()[0].target, store.goals()[0].target]).toEqual([0, 3]);
  });

  it('lists the routine blocks of a category', () => {
    expect(createStore().store.categoryBlocks('study')).toEqual([
      { name: 'C# study', when: 'Mon–Fri · 13:30–15:00' },
    ]);
  });
});
