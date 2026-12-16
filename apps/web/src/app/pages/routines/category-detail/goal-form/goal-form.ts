import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { fieldValue } from '../../../../core/forms/field-value';
import { formatDate } from '@angular/common';
import { withAlpha } from '../../../../core/routines/category';
import {
  GOAL_PERIODS,
  GOAL_TYPE_LABELS,
  Goal,
  GoalChanges,
  GoalPeriod,
  GoalType,
  GoalWeekTarget,
  goalPeriodInfo,
  periodFooter,
  usesDots,
} from '../../../../core/routines/goal';
import { GoalDraft } from '../../../../core/routines/routines-store';
import { takesWeekTargets, withWeekTarget } from '../../../../core/routines/goal-week-targets';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

const ISO_DATE_FORMAT = 'yyyy-MM-dd';
const DEFAULT_CUSTOM_PERIOD_DAYS = 50;
const MAX_PREVIEW_DOTS = 10;

const GOAL_TYPE_OPTIONS: readonly {
  readonly value: GoalType;
  readonly label: string;
  readonly description: string;
}[] = [
  {
    value: 'frequency',
    label: 'By frequency',
    description: 'Complete blocks of this category X times in the period.',
  },
  {
    value: 'objective',
    label: 'By objective',
    description: 'A specific milestone you mark as achieved.',
  },
];

/** A kind of week of the rotation, named after the routine that leads it, e.g. "Light". */
export interface WeekKind {
  readonly routineId: string;
  readonly name: string;
}

/** A kind of week with what its field shows: its own target, or empty for the usual one. */
interface WeekTargetField extends WeekKind {
  readonly value: string;
}

/** Inline form to define a goal for a category, with a live preview of the resulting card. */
@Component({
  selector: 'app-goal-form',
  imports: [TranslatePipe],
  templateUrl: './goal-form.html',
  styleUrl: './goal-form.css',
})
export class GoalForm implements OnInit {
  readonly categoryId = input.required<string>();
  readonly color = input.required<string>();
  readonly today = input.required<Date>();
  /** The goal being edited; leave unset to set a new one. */
  readonly goal = input<Goal | undefined>(undefined);
  /** Kinds of week a weekly frequency goal can have its own target in; none while the rotation is off. */
  readonly weekKinds = input<readonly WeekKind[]>([]);
  readonly create = output<GoalDraft>();
  readonly save = output<GoalChanges>();
  readonly dismiss = output();

  protected readonly typeOptions = GOAL_TYPE_OPTIONS;
  protected readonly periods = GOAL_PERIODS;
  protected readonly name = signal('');
  protected readonly type = signal<GoalType>('frequency');
  protected readonly period = signal<GoalPeriod>('weekly');
  protected readonly times = signal(3);
  protected readonly to = signal('');
  protected readonly weekTargets = signal<readonly GoalWeekTarget[]>([]);
  protected readonly isEditing = computed(() => this.goal() !== undefined);
  protected readonly showsWeekTargets = computed(
    () =>
      takesWeekTargets({ type: this.type(), period: this.period() }) && this.weekKinds().length > 0,
  );
  protected readonly weekTargetFields = computed<WeekTargetField[]>(() =>
    this.weekKinds().map((kind) => ({
      ...kind,
      value: String(
        this.weekTargets().find((target) => target.routineId === kind.routineId)?.target ?? '',
      ),
    })),
  );

  protected readonly ring = computed(() => withAlpha(this.color(), 0.4));
  protected readonly selectedTint = computed(() => withAlpha(this.color(), 0.08));
  protected readonly selectedBorder = computed(() => withAlpha(this.color(), 0.5));
  protected readonly cadence = computed(
    () => `${this.times() === 1 ? 'time' : 'times'} ${goalPeriodInfo(this.period()).cadence}`,
  );
  protected readonly previewTag = computed(
    () => `${GOAL_TYPE_LABELS[this.type()]} · ${goalPeriodInfo(this.period()).label}`,
  );
  protected readonly previewUsesDots = computed(() =>
    usesDots({ type: this.type(), target: this.times() }),
  );
  protected readonly previewDots = computed(() =>
    Array.from({ length: Math.min(this.times(), MAX_PREVIEW_DOTS) }, (_, index) => index),
  );
  protected readonly previewValue = computed(() =>
    this.type() === 'frequency'
      ? `0 of ${this.times()} ${this.times() === 1 ? 'time' : 'times'}`
      : 'Not achieved yet',
  );
  /** A custom period only has an end: the API counts everything up to its deadline. */
  protected readonly previewFooter = computed(() =>
    periodFooter(this.period(), this.today(), this.customTo()),
  );

  protected readonly customTo = computed(
    () => this.to() || this.isoDate(DEFAULT_CUSTOM_PERIOD_DAYS),
  );

  /** Fills the fields from the goal being edited; a new goal keeps the defaults. */
  ngOnInit(): void {
    const goal = this.goal();
    if (goal === undefined) return;
    this.name.set(goal.title);
    this.type.set(goal.type);
    this.period.set(goal.period);
    if (goal.type === 'frequency') this.times.set(goal.target);
    this.to.set(goal.deadline ?? '');
    this.weekTargets.set(goal.weekTargets ?? []);
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    const title = this.name().trim();
    if (title === '') return;
    const draft = this.toDraft(title);
    if (!this.isEditing()) {
      this.create.emit(draft);
      return;
    }
    this.save.emit({
      title: draft.title,
      period: draft.period,
      target: draft.target,
      unit: draft.unit,
      deadline: draft.deadline,
      weekTargets: draft.weekTargets,
    });
  }

  protected readonly textOf = fieldValue;

  /**
   * Sets a kind of week's target from its field: empty goes back to the usual target, zero means no
   * goal in those weeks, and it never goes below zero, matching the field's `min`.
   * @example this.setWeekTarget('light', event) // field reads "2"
   */
  protected setWeekTarget(routineId: string, event: Event): void {
    const text = this.textOf(event).trim();
    const count = text === '' ? undefined : Math.max(0, Number.parseInt(text, 10) || 0);
    this.weekTargets.update((targets) => withWeekTarget(targets, routineId, count));
  }

  /** Number fields never go below one, matching their `min` attribute. */
  protected countOf(event: Event): number {
    return Math.max(1, Number.parseInt(this.textOf(event), 10) || 1);
  }

  /**
   * An objective has no count to fill in: it is achieved or not, so a new one is stored with a target
   * of one. An edited objective keeps the target and unit it had (older ones count, say, 12 modules),
   * since the form shows no field that could have changed them.
   */
  private toDraft(title: string): GoalDraft {
    const isFrequency = this.type() === 'frequency';
    return {
      categoryId: this.categoryId(),
      title,
      type: this.type(),
      period: this.period(),
      target: isFrequency ? this.times() : (this.goal()?.target ?? 1),
      unit: isFrequency ? undefined : this.goal()?.unit,
      deadline: this.period() === 'custom' ? this.customTo() : undefined,
      weekTargets: takesWeekTargets({ type: this.type(), period: this.period() })
        ? this.weekTargets()
        : [],
    };
  }

  private isoDate(daysFromToday: number): string {
    const today = this.today();
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysFromToday);
    return formatDate(date, ISO_DATE_FORMAT, 'en-US');
  }
}
