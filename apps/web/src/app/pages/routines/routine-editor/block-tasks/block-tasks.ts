import { Component, computed, inject, input, signal } from '@angular/core';
import { Clock } from '../../../../core/calendar/clock';
import { isoDate } from '../../../../core/calendar/date-label';
import { weekdayIndex } from '../../../../core/calendar/time-of-day';
import { Category, findCategory } from '../../../../core/routines/category';
import { RoutineBlock } from '../../../../core/routines/routine';
import {
  Task,
  TaskDraft,
  TaskPreset,
  repeatLabel,
  tasksOfCategory,
} from '../../../../core/routines/task';
import { TasksStore } from '../../../../core/routines/tasks-store';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { TaskForm } from '../../today/task-form/task-form';

interface BlockTaskView {
  readonly task: Task;
  /** How often it repeats, or its day when it is a one-time task, e.g. "Every day". */
  readonly repeat: string;
}

/**
 * The tasks of a routine block, under its row in the routine editor: they are the tasks of the
 * block's category, the same ones the Today page shows when the block is picked. Tasks are saved
 * right away, apart from the routine's own "Save routine".
 */
@Component({
  selector: 'app-block-tasks',
  imports: [TranslatePipe, TaskForm],
  templateUrl: './block-tasks.html',
  styleUrl: './block-tasks.css',
})
export class BlockTasks {
  private readonly tasksStore = inject(TasksStore);
  private readonly clock = inject(Clock);

  readonly block = input.required<RoutineBlock>();
  readonly categories = input.required<readonly Category[]>();
  /** Weekdays the routine runs on: what a new task repeating on "Some days" starts with. */
  readonly routineDays = input.required<readonly number[]>();

  protected readonly today = isoDate(this.clock.now());
  protected readonly weekday = weekdayIndex(this.clock.now());
  protected readonly isAdding = signal(false);
  protected readonly editingTaskId = signal<string | undefined>(undefined);
  protected readonly category = computed(() =>
    findCategory(this.categories(), this.block().categoryId),
  );
  protected readonly tasks = computed((): BlockTaskView[] => {
    const categoryId = this.block().categoryId;
    if (categoryId === undefined) return [];
    return tasksOfCategory(this.tasksStore.tasks(), categoryId).map((task) => ({
      task,
      repeat: repeatLabel(task, this.today),
    }));
  });
  /** The task being edited as a list of at most one, so another task's form is rebuilt. */
  protected readonly editingTasks = computed(() =>
    this.tasks()
      .map((item) => item.task)
      .filter((task) => task.id === this.editingTaskId()),
  );
  /** Block tasks are usually part of the routine, so a new one repeats every day by default. */
  protected readonly preset = computed((): TaskPreset => ({
    categoryId: this.block().categoryId,
    repeat: 'daily',
    days: this.routineDays(),
  }));

  protected startAdding(): void {
    this.editingTaskId.set(undefined);
    this.isAdding.set(true);
  }

  protected startEditing(taskId: string): void {
    this.isAdding.set(false);
    this.editingTaskId.set(taskId);
  }

  protected closeForm(): void {
    this.isAdding.set(false);
    this.editingTaskId.set(undefined);
  }

  protected addTask(draft: TaskDraft): void {
    this.tasksStore.addTask(draft);
    this.closeForm();
  }

  protected saveTask(taskId: string, draft: TaskDraft): void {
    this.tasksStore.updateTask(taskId, draft);
    this.closeForm();
  }

  protected deleteTask(taskId: string): void {
    if (this.editingTaskId() === taskId) this.editingTaskId.set(undefined);
    this.tasksStore.deleteTask(taskId);
  }
}
