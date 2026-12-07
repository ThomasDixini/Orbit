import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { LoadFailed } from '../../../../components/load-failed/load-failed';
import { FinanceCategory } from '../../../../core/finances/finance-references';
import { SinkingFund, SinkingFundDraft } from '../../../../core/finances/sinking-funds';
import { SinkingFundsStore } from '../../../../core/finances/sinking-funds-store';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { SinkingFundForm } from './sinking-fund-form';
import { ClosureDecision, SinkingFundList } from './sinking-fund-list';

/** The sinking fund form open below the funds, if any. */
type FundPanel =
  { readonly kind: 'new' } | { readonly kind: 'edit'; readonly fund: SinkingFund } | null;

/**
 * The sinking funds next to the income split: the money set aside each month for bills paid from time
 * to time, with the form to add, edit and delete them. Owns its data, so the page only gives it the
 * categories a fund can belong to.
 *
 * @example <app-sinking-funds-section [categories]="store.categories()" />
 */
@Component({
  selector: 'app-sinking-funds-section',
  imports: [TranslatePipe, LoadFailed, SinkingFundList, SinkingFundForm],
  providers: [SinkingFundsStore],
  templateUrl: './sinking-funds-section.html',
  styleUrl: './sinking-funds-section.css',
})
export class SinkingFundsSection {
  readonly categories = input.required<readonly FinanceCategory[]>();

  private readonly sinkingFunds = inject(SinkingFundsStore);
  /** The saves accepted when a save was sent; the form closes once the count grows past it. */
  private readonly savesAtSend = signal<number | null>(null);

  protected readonly today = this.sinkingFunds.today;
  protected readonly funds = this.sinkingFunds.funds;
  protected readonly fundsTotalCents = this.sinkingFunds.totalMonthlyCents;
  protected readonly fundsLoaded = this.sinkingFunds.isLoaded;
  protected readonly fundsLoadFailed = this.sinkingFunds.hasLoadFailed;
  protected readonly fundsActionFailed = this.sinkingFunds.hasActionFailed;
  protected readonly fundPanel = signal<FundPanel>(null);

  constructor() {
    effect(() => this.closeFundFormAfterSave());
  }

  protected reloadFunds(): void {
    this.sinkingFunds.reload();
  }

  protected openFundForm(panel: FundPanel): void {
    this.savesAtSend.set(null);
    this.fundPanel.set(panel);
  }

  /**
   * Sends the form's fund. The form stays open until the refreshed list arrives, so a failed save
   * does not lose what was typed.
   * @example this.saveFund({ id: null, draft: { description: 'IPVA', categoryId: 'transport', amountCents: 120000, schedule: { kind: 'fixedDate', month: 1, day: 15 } } })
   */
  protected saveFund(saved: { id: string | null; draft: SinkingFundDraft }): void {
    this.savesAtSend.set(this.sinkingFunds.savedCount());
    this.sinkingFunds.save(saved.draft, saved.id ?? undefined);
  }

  protected removeFund(fund: SinkingFund): void {
    this.sinkingFunds.remove(fund.id);
  }

  protected decideClosure(decision: ClosureDecision): void {
    this.sinkingFunds.decideClosure(decision.fund, decision.choice);
  }

  private closeFundFormAfterSave(): void {
    const awaited = this.savesAtSend();
    if (awaited === null || this.sinkingFunds.savedCount() === awaited) return;
    untracked(() => this.openFundForm(null));
  }
}
