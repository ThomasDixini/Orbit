import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { shortDateLabel } from '../../../../core/calendar/date-label';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { Translator } from '../../../../core/i18n/translator';
import { companyInitial } from '../../../../core/jobs/dashboard-view';
import { SOURCE_LABELS, STATUS_LABELS } from '../../../../core/jobs/job-labels';
import { RecentMove } from '../../../../core/jobs/recent-moves';

/** A recent move with its texts ready to show. */
interface MoveLine {
  readonly move: RecentMove;
  readonly initial: string;
  readonly detail: string;
}

/**
 * The latest status changes across all jobs, each with the company's initial, the job and the status
 * it entered.
 * @example <app-recent-moves-card [moves]="view.moves" />
 */
@Component({
  selector: 'app-recent-moves-card',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './recent-moves-card.html',
  styleUrl: './recent-moves-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecentMovesCard {
  readonly moves = input.required<readonly RecentMove[]>();

  private readonly locale = inject(LOCALE_ID);
  private readonly translator = inject(Translator);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly lines = computed<readonly MoveLine[]>(() =>
    this.moves().map((move) => ({
      move,
      initial: companyInitial(move.company),
      detail: this.detailOf(move),
    })),
  );

  private detailOf(move: RecentMove): string {
    const source = this.translator.translate(SOURCE_LABELS[move.source]);
    return [move.company, source, shortDateLabel(move.on, this.locale)].join(' · ');
  }
}
