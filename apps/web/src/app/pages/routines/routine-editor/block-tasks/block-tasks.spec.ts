import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Clock } from '../../../../core/calendar/clock';
import { FixedClock } from '../../../../core/calendar/fixed-clock';
import { FakeTasksGateway } from '../../../../core/routines/fake-tasks-gateway';
import { provideFakeRoutinesGateways } from '../../../../core/routines/fake-routines-gateways';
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
  return [...element(fixture).querySelectorAll('app-block-tasks .task-title')].map((title) =>
    title.textContent?.trim(),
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

describe('Routine editor block tasks', () => {
  beforeEach(() => {
    tasksGateway = new FakeTasksGateway();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Clock, useValue: new FixedClock(MONDAY) },
        ...provideFakeRoutinesGateways(undefined, undefined, undefined, tasksGateway),
      ],
    });
  });

  it('counts the tasks of each block category on its row', () => {
    const fixture = createEditor();

    const counts = [...element(fixture).querySelectorAll('.tasks-toggle')].map((toggle) =>
      toggle.textContent?.trim(),
    );

    expect(counts).toEqual(['0', '0', '2', '1']);
  });

  it('lists the tasks of the block category under its row', () => {
    const fixture = createEditor();

    openTasksOf(fixture, 'C# study');

    expect(taskTitles(fixture)).toEqual(['Review class notes', 'Do the LINQ exercises']);
  });

  it('asks for a category before tasks can be linked to a block', () => {
    const fixture = createEditor();

    openTasksOf(fixture, 'Lunch');

    expect(element(fixture).querySelector('app-block-tasks .no-category')).not.toBeNull();
    expect(element(fixture).querySelector('app-block-tasks .add-task')).toBeNull();
  });

  it('adds a daily task in the block category, saved without saving the routine', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'Networking');
    click(fixture, 'app-block-tasks .add-task');
    typeTitle(fixture, 'Update LinkedIn');

    click(fixture, 'app-block-tasks .task-form [type="submit"]');

    expect(tasksGateway.saved).toEqual([
      expect.objectContaining({
        title: 'Update LinkedIn',
        categoryId: 'networking',
        repeat: 'daily',
      }),
    ]);
    expect(taskTitles(fixture)).toEqual(['Message 2 contacts', 'Update LinkedIn']);
    expect(element(fixture).querySelector<HTMLButtonElement>('.save')!.disabled).toBe(true);
  });

  it('deletes a task of the block', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'C# study');

    click(fixture, '[aria-label="Delete Review class notes"]');

    expect(tasksGateway.deleted).toEqual(['t2']);
    expect(taskTitles(fixture)).toEqual(['Do the LINQ exercises']);
  });

  it('closes the tasks when the same block is clicked again', () => {
    const fixture = createEditor();
    openTasksOf(fixture, 'C# study');

    openTasksOf(fixture, 'C# study');

    expect(element(fixture).querySelector('app-block-tasks')).toBeNull();
  });
});
