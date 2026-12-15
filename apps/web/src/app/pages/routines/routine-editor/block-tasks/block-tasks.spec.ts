import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Clock } from '../../../../core/calendar/clock';
import { FixedClock } from '../../../../core/calendar/fixed-clock';
import { FakeTasksGateway } from '../../../../core/routines/fake-tasks-gateway';
import { provideFakeRoutinesGateways } from '../../../../core/routines/fake-routines-gateways';
import { SAMPLE_TASKS } from '../../../../core/routines/sample-routines';
import { Task } from '../../../../core/routines/task';
import { RoutineEditor } from '../routine-editor';

/** Monday 26 Oct 2026. */
const MONDAY = new Date(2026, 9, 26, 9, 0);

let tasksGateway: FakeTasksGateway;

function createEditor(): ComponentFixture<RoutineEditor> {
  const fixture = TestBed.createComponent(RoutineEditor);
  fixture.detectChanges();
  return fixture;
}

function element(fixture: ComponentFixture<RoutineEditor>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function click(fixture: ComponentFixture<RoutineEditor>, selector: string): void {
  element(fixture).querySelector<HTMLButtonElement>(selector)!.click();
  fixture.detectChanges();
}

function openTasksOf(fixture: ComponentFixture<RoutineEditor>, blockName: string): void {
  click(fixture, `[aria-label="Tasks for ${blockName}"]`);
}

function taskTitles(fixture: ComponentFixture<RoutineEditor>): (string | undefined)[] {
  return [...element(fixture).querySelectorAll('app-block-tasks > .tasks .task-title')].map(
    (title) => title.textContent?.trim(),
  );
}

function unlinkedTitles(fixture: ComponentFixture<RoutineEditor>): (string | undefined)[] {
  return [...element(fixture).querySelectorAll('app-block-tasks .unlinked .task-title')].map(
    (title) => title.textContent?.trim(),
  );
}

function typeTitle(fixture: ComponentFixture<RoutineEditor>, value: string): void {
  const input = element(fixture).querySelector<HTMLInputElement>(
    'app-block-tasks .task-form input',
  )!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

/** The sample tasks, which belong to no block, plus one of the "C# study" block. */
const TASKS: readonly Task[] = [
  ...SAMPLE_TASKS,
  {
    id: 'kata',
    title: 'LINQ kata',
    categoryId: 'study',
    blockId: 'csharp',
    repeat: 'daily',
    days: [],
  },
];

describe('Routine editor block tasks', () => {
  beforeEach(() => {
    tasksGateway = new FakeTasksGateway(TASKS);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Clock, useValue: new FixedClock(MONDAY) },
        ...provideFakeRoutinesGateways(undefined, undefined, undefined, tasksGateway),
      ],
    });
  });

  it('counts the tasks of each block on its row', () => {
    const fixture = createEditor();

    const counts = [...element(fixture).querySelectorAll('.tasks-toggle')].map((toggle) =>
      toggle.textContent?.trim(),
    );

    expect(counts).toEqual(['0', '0', '1', '0']);
  });

  it('lists the tasks of the block, and apart those of its category with no block', () => {
    const fixture = createEditor();

    openTasksOf(fixture, 'C# study');

    expect(taskTitles(fixture)).toEqual(['LINQ kata']);
    expect(unlinkedTitles(fixture)).toEqual(['Review class notes', 'Do the LINQ exercises']);
  });

  it('adds a task to a block with no category', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'Lunch');
    click(fixture, 'app-block-tasks .add-task');
    typeTitle(fixture, 'Take vitamins');

    click(fixture, 'app-block-tasks .task-form [type="submit"]');

    expect(tasksGateway.saved).toEqual([
      expect.objectContaining({ title: 'Take vitamins', blockId: 'lunch', categoryId: undefined }),
    ]);
    expect(taskTitles(fixture)).toEqual(['Take vitamins']);
  });

  it('adds a daily task to the block and its category, saved without saving the routine', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'Networking');
    click(fixture, 'app-block-tasks .add-task');
    typeTitle(fixture, 'Update LinkedIn');

    click(fixture, 'app-block-tasks .task-form [type="submit"]');

    expect(tasksGateway.saved).toEqual([
      expect.objectContaining({
        title: 'Update LinkedIn',
        blockId: 'network',
        categoryId: 'networking',
        repeat: 'daily',
      }),
    ]);
    expect(taskTitles(fixture)).toEqual(['Update LinkedIn']);
    expect(element(fixture).querySelector<HTMLButtonElement>('.save')!.disabled).toBe(true);
  });

  it('keeps the block when a task of it is edited', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'C# study');
    click(fixture, '[aria-label="Edit LINQ kata"]');
    typeTitle(fixture, 'Two LINQ katas');

    click(fixture, 'app-block-tasks .task-form [type="submit"]');

    expect(tasksGateway.saved).toEqual([
      expect.objectContaining({ id: 'kata', title: 'Two LINQ katas', blockId: 'csharp' }),
    ]);
  });

  it('links a task of the category that has no block to this block', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'C# study');

    click(fixture, '[aria-label="Link Review class notes to this block"]');

    expect(tasksGateway.saved).toEqual([
      expect.objectContaining({ id: 't2', title: 'Review class notes', blockId: 'csharp' }),
    ]);
    expect(taskTitles(fixture)).toEqual(['Review class notes', 'LINQ kata']);
    expect(unlinkedTitles(fixture)).toEqual(['Do the LINQ exercises']);
  });

  it('deletes a task of the block', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'C# study');

    click(fixture, '[aria-label="Delete LINQ kata"]');

    expect(tasksGateway.deleted).toEqual(['kata']);
    expect(taskTitles(fixture)).toEqual([]);
  });

  it('closes the tasks when the same block is clicked again', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'C# study');

    openTasksOf(fixture, 'C# study');

    expect(element(fixture).querySelector('app-block-tasks')).toBeNull();
  });
});
