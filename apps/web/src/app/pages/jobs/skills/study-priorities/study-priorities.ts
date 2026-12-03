import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { pluralKey } from '../../../../core/jobs/count-text';
import { StudyPriority } from '../../../../core/jobs/skill-demand';

/**
 * The skills to study first, with a button to turn them into study goals. Presentational: the
 * page creates the goals. Says so instead when no skill is missing.
 * @example <app-study-priorities [priorities]="view.priorities" (turnedIntoGoals)="createGoals()" />
 */
@Component({
  selector: 'app-study-priorities',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './study-priorities.html',
  styleUrl: './study-priorities.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudyPriorities {
  readonly priorities = input.required<readonly StudyPriority[]>();
  /** True while the goals are being created, so the button cannot be pressed twice. */
  readonly isCreating = input(false);
  /** True once the goals exist in Routines; shows the notice with the link. */
  readonly isCreated = input(false);
  readonly turnedIntoGoals = output();

  protected readonly detailKey = (priority: StudyPriority): string =>
    pluralKey(
      priority.skill.jobs,
      'In 1 job · required in {required}',
      'In {count} jobs · required in {required}',
    );
}
