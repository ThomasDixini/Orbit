import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { pluralKey } from '../../../../core/jobs/count-text';
import { SkillPair } from '../../../../core/jobs/skill-demand';

/**
 * The pairs of skills that show up most in the same job. Hidden when there are none.
 * @example <app-skill-pairs [pairs]="view.pairs" />
 */
@Component({
  selector: 'app-skill-pairs',
  imports: [TranslatePipe],
  template: `@if (pairs().length > 0) {
    <section class="ui-card card" [attr.aria-label]="'Skills that go together' | t">
      <h2 class="card-title">{{ 'Skills that go together' | t }}</h2>
      <p class="sub ui-muted">{{ 'Pairs that show up most in the same job.' | t }}</p>
      <ul class="list">
        @for (pair of pairs(); track pair.first + '+' + pair.second) {
          <li class="row">
            <span class="names">{{ pair.first }} + {{ pair.second }}</span>
            <span class="count ui-muted ui-tabular">
              {{ countKey(pair) | t: { count: pair.count } }}
            </span>
          </li>
        }
      </ul>
    </section>
  }`,
  styleUrl: './skill-pairs.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillPairs {
  readonly pairs = input.required<readonly SkillPair[]>();

  protected readonly countKey = (pair: SkillPair): string =>
    pluralKey(pair.count, '1 job', '{count} jobs');
}
