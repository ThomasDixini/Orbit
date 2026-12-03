import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { pluralKey } from '../../../../core/jobs/count-text';
import { toPercent } from '../../../../core/jobs/dashboard-view';
import { SkillCoverage, StudyPriority } from '../../../../core/jobs/skill-demand';

/**
 * The four numbers at the top of the Skills page: average coverage, jobs fully met, distinct
 * skills asked and the biggest gap.
 * @example <app-coverage-tiles [coverage]="view.coverage" [biggestGap]="view.biggestGap" />
 */
@Component({
  selector: 'app-coverage-tiles',
  imports: [TranslatePipe],
  template: `<section class="tiles" [attr.aria-label]="'Your coverage' | t">
    <div class="tile">
      <p class="label">{{ 'Your average coverage' | t }}</p>
      <p class="value ui-tabular">{{ averagePercent() }}%</p>
      <p class="caption">{{ 'of the required skills, per job' | t }}</p>
    </div>
    <div class="tile">
      <p class="label">{{ 'Jobs you meet 100%' | t }}</p>
      <p class="value ui-tabular">{{ coverage().fullyMet }}</p>
      <p class="caption">{{ consideredKey() | t: { count: coverage().considered } }}</p>
    </div>
    <div class="tile">
      <p class="label">{{ 'Distinct skills asked' | t }}</p>
      <p class="value ui-tabular">{{ coverage().distinctSkills }}</p>
      <p class="caption">{{ ownedKey() | t: { count: coverage().ownedDistinct } }}</p>
    </div>
    <div class="tile">
      <p class="label">{{ 'Biggest gap' | t }}</p>
      <p class="value gap">{{ biggestGap()?.skill.name ?? '—' }}</p>
      <p class="caption">{{ gapCaption() | t: gapParams() }}</p>
    </div>
  </section>`,
  styleUrl: './coverage-tiles.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoverageTiles {
  readonly coverage = input.required<SkillCoverage>();
  /** The skill to study first; undefined when the user has every skill asked. */
  readonly biggestGap = input<StudyPriority | undefined>(undefined);

  protected readonly averagePercent = computed(() => toPercent(this.coverage().average));
  protected readonly consideredKey = computed(() =>
    pluralKey(this.coverage().considered, 'of 1 job considered', 'of {count} jobs considered'),
  );
  protected readonly ownedKey = computed(() =>
    pluralKey(this.coverage().ownedDistinct, 'you have 1 of them', 'you have {count} of them'),
  );
  protected readonly gapCaption = computed(() =>
    this.biggestGap() === undefined
      ? 'You have every skill asked'
      : pluralKey(
          this.coverage().considered,
          'asked in {jobs} of 1 job',
          'asked in {jobs} of {total} jobs',
        ),
  );
  protected readonly gapParams = computed(() => ({
    jobs: this.biggestGap()?.skill.jobs ?? 0,
    total: this.coverage().considered,
  }));
}
