import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { SkillBar } from '../../../../core/jobs/dashboard-view';

/**
 * The skills the jobs ask for most, as bars of the share of jobs. A skill the user has is a solid
 * bar and one missing is a hatched outline, so the two differ by more than color.
 * @example <app-skills-card [skills]="view.skills" />
 */
@Component({
  selector: 'app-skills-card',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './skills-card.html',
  styleUrl: './skills-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillsCard {
  readonly skills = input.required<readonly SkillBar[]>();
}
