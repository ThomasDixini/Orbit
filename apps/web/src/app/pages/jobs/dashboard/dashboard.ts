import { Component } from '@angular/core';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

/** Job Search dashboard; a placeholder until the search numbers are built. */
@Component({
  selector: 'app-jobs-dashboard',
  imports: [PageHeading, TranslatePipe],
  template: `<div class="page ui-enter">
    <app-page-heading eyebrow="Job Search" eyebrowIcon="jobs" heading="Dashboard" />
    <p class="ui-card placeholder">{{ 'Coming next' | t }}</p>
  </div>`,
  styles: `
    :host {
      display: block;
    }

    .page {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .placeholder {
      margin: 0;
      color: var(--color-text-muted);
    }
  `,
})
export class Dashboard {}
