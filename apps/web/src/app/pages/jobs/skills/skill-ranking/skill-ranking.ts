import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { toPercent } from '../../../../core/jobs/dashboard-view';
import { SkillDemand } from '../../../../core/jobs/skill-demand';

/** A request to mark a skill as owned or not owned. */
export interface SkillOwnershipRequest {
  readonly name: string;
  readonly owned: boolean;
}

/** One table row: the skill and how wide each part of its bar is, 0 to 100. */
interface RankingRow {
  readonly skill: SkillDemand;
  readonly requiredWidth: number;
  readonly desiredWidth: number;
}

/**
 * Every skill the jobs ask for, with how many jobs ask at each level and a button to say whether
 * the user has it. Presentational: the page saves the answer.
 * @example <app-skill-ranking [skills]="view.ranking" (ownedChanged)="store.setSkillOwned($event.name, $event.owned)" />
 */
@Component({
  selector: 'app-skill-ranking',
  imports: [TranslatePipe],
  templateUrl: './skill-ranking.html',
  styleUrl: './skill-ranking.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillRanking {
  readonly skills = input.required<readonly SkillDemand[]>();
  readonly ownedChanged = output<SkillOwnershipRequest>();

  protected readonly rows = computed(() => toRows(this.skills()));
  protected readonly toPercent = toPercent;

  protected toggle(skill: SkillDemand): void {
    this.ownedChanged.emit({ name: skill.name, owned: !skill.owned });
  }
}

function toRows(skills: readonly SkillDemand[]): readonly RankingRow[] {
  const most = Math.max(0, ...skills.map((skill) => skill.jobs));
  const widthOf = (count: number): number => (most === 0 ? 0 : (count / most) * 100);
  return skills.map((skill) => ({
    skill,
    requiredWidth: widthOf(skill.requiredIn),
    desiredWidth: widthOf(skill.desiredIn),
  }));
}
