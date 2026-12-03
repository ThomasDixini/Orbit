import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { pluralKey } from '../../../../core/jobs/count-text';
import { SkillDemand } from '../../../../core/jobs/skill-demand';

/**
 * The skills that show up most in the jobs and the user does not have, with a button to turn them
 * into study goals. Presentational: the page creates the goals. Hidden when nothing is missing.
 * @example <app-missing-skills [skills]="view.missing" (turnedIntoGoals)="createGoals()" />
 */
@Component({
  selector: 'app-missing-skills',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './missing-skills.html',
  styleUrl: './missing-skills.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissingSkills {
  readonly skills = input.required<readonly SkillDemand[]>();
  /** True while the goals are being created, so the button cannot be pressed twice. */
  readonly isCreating = input(false);
  /** True once the goals exist in Routines; shows the notice with the link. */
  readonly isCreated = input(false);
  readonly turnedIntoGoals = output();

  protected readonly chipKey = (skill: SkillDemand): string =>
    pluralKey(skill.jobs, '{skill} · 1 job', '{skill} · {count} jobs');
  protected readonly heading = "What shows up most and you don't have yet";
}
