import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { OffersView } from '../../../../core/jobs/dashboard-view';

/**
 * How many offers stand and at which companies. Shows nothing while there are none.
 * @example <app-offers-card [offers]="view.offers" />
 */
@Component({
  selector: 'app-offers-card',
  imports: [TranslatePipe],
  template: `@if (offers().count > 0) {
    <section class="ui-card card" [attr.aria-label]="'Offers' | t">
      <h2 class="card-title">{{ 'Offers' | t }}</h2>
      <p class="count ui-tabular">{{ offers().count }}</p>
      <ul class="companies">
        @for (company of offers().companies; track $index) {
          <li>{{ company }}</li>
        }
      </ul>
    </section>
  }`,
  styleUrl: './offers-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OffersCard {
  readonly offers = input.required<OffersView>();
}
