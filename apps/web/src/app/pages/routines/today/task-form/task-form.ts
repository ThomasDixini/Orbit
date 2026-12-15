import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { fieldValue } from '../../../../core/forms/field-value';
import { Category } from '../../../../core/routines/category';
import { WEEKDAY_LABELS } from '../../../../core/routines/routine';
import {
  TASK_REPEAT_OPTIONS,
  Task,
  TaskDraft,
  TaskPreset,
  TaskRepeat,
  isDated,
  repeatLabel,
} from '../../../../core/routines/task';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/**
 * Inline form on the Today card: what the task is, how often it repeats (or on which day, for a
 * one-time task) and its category. Sets a new task, or edits the one given in `task`.
 */
@Component({
  selector: 'app-task-form',
  imports: [TranslatePipe],
  templateUrl: './task-form.html',
  styleUrl: './task-form.css',
})
export class TaskForm {
  readonly categories = input.required<readonly Category[]>();
  /** Today's weekday (Monday = 0), preselected when a new task repeats on some days and no preset names any. */
  readonly weekday = input.required<number>();
  /** Today as an ISO date: the default day of a one-time task. */
  readonly today = input.required<string>();
  /** The task being edited; leave unset to set a new one. */
  readonly task = input<Task | undefined>(undefined);
  /** What a new task starts with, e.g. the category of the routine block it is added from. */
  readonly preset = input<TaskPreset>({});
  readonly save = output<TaskDraft>();
  readonly dismiss = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // The form opens at the top of the card, which can be far from the row that opened it (or off
    // screen on a phone): put the cursor in the title so the user lands on it.
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLInputElement>('input')?.focus(),
    );
  }

  protected readonly repeatOptions = TASK_REPEAT_OPTIONS;
  protected readonly weekdayLabels = WEEKDAY_LABELS;
  protected readonly isEditing = computed(() => this.task() !== undefined);
  // Linked to the task so the fields follow it: they fill in when the form opens on a task and
  // refill if it is pointed at another one, instead of keeping what was typed for the previous.
  protected readonly title = linkedSignal(() => this.task()?.title ?? '');
  protected readonly categoryId = linkedSignal(
    () => this.task()?.categoryId ?? this.preset().categoryId ?? '',
  );
  protected readonly repeat = linkedSignal<TaskRepeat>(
    () => this.task()?.repeat ?? this.preset().repeat ?? 'once',
  );
  protected readonly date = linkedSignal(() => this.task()?.date ?? this.today());
  private readonly pickedDays = linkedSignal<readonly number[] | undefined>(() => {
    const days = this.task()?.days ?? [];
    return days.length > 0 ? days : undefined;
  });
  protected readonly days = computed(() => this.pickedDays() ?? this.defaultDays());
  /**
   * The earliest day the date field accepts: today, or the task's own day when that is earlier, so
   * an overdue task can still be saved (to change its title, say) without picking a new date.
   */
  protected readonly earliestDate = computed(() => {
    const own = this.task()?.date;
    return own !== undefined && own < this.today() ? own : this.today();
  });
  protected readonly canSave = computed(
    () =>
      this.title().trim() !== '' &&
      (this.repeat() !== 'weekly' || this.days().length > 0) &&
      (!this.asksForDate() || this.date() >= this.earliestDate()),
  );
  /** Whether the form asks for a date: the day of a one-time task, or where a monthly or yearly starts. */
  protected readonly asksForDate = computed(() => isDated(this.repeat()));
  /** How a monthly or yearly task will repeat from the picked date, e.g. "Every month on day 5". */
  protected readonly repeatHint = computed(() =>
    this.repeat() === 'once'
      ? ''
      : repeatLabel({ repeat: this.repeat(), days: [], date: this.date() }),
  );

  private defaultDays(): readonly number[] {
    const preset = this.preset().days ?? [];
    return preset.length > 0 ? preset : [this.weekday()];
  }

  protected toggleDay(day: number): void {
    const days = this.days();
    this.pickedDays.set(
      days.includes(day) ? days.filter((current) => current !== day) : [...days, day],
    );
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    if (!this.canSave()) return;
    this.save.emit({
      title: this.title().trim(),
      // The form has no block field: a task keeps the block it was made in.
      blockId: this.task()?.blockId ?? this.preset().blockId,
      categoryId: this.categoryId() || undefined,
      repeat: this.repeat(),
      days:
        this.repeat() === 'weekly' ? [...this.days()].sort((first, second) => first - second) : [],
      date: this.asksForDate() ? this.date() : undefined,
    });
  }

  protected readonly valueOf = fieldValue;
}
