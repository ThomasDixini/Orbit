import {
  Component,
  ElementRef,
  LOCALE_ID,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  INVESTMENT_KIND_OPTIONS,
  Investment,
  InvestmentKind,
  InvestmentTracking,
  isBalanceTracked,
  isValidQuantity,
  parseQuantityThousandths,
  quantityText,
  tradeTotalCents,
} from '../../../../core/finances/investments';
import {
  amountText,
  formatMoney,
  isValidAmount,
  parseAmountCents,
} from '../../../../core/finances/money';
import { InvestmentLink } from '../../../../core/finances/transaction';
import { suggestedUnitPriceCents } from '../../../../core/finances/transaction-movements';
import { fieldValue } from '../../../../core/forms/field-value';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { IdGenerator } from '../../../../core/ids/id-generator';

/** What the dialog settles: the link, and the investment to create first when it is a new one. */
export interface InvestmentChoice {
  readonly link: InvestmentLink;
  readonly newInvestment?: Investment;
}

const NEW_INVESTMENT = '';
const MAX_NAME_LENGTH = 40;

/**
 * Asks which investment a transaction moved, as recording it on the Investments page would: an existing
 * one or a new one, and for one followed by purchases and sales, how many units at what price. Money
 * going out buys (or is deposited), money coming in sells (or is withdrawn).
 *
 * @example <app-investment-link-dialog [investments]="investments()" [amountCents]="38450" [isIncome]="false" (choose)="link($event)" (dismiss)="close()" />
 */
@Component({
  selector: 'app-investment-link-dialog',
  imports: [TranslatePipe],
  templateUrl: './investment-link-dialog.html',
  styleUrl: './investment-link-dialog.css',
})
export class InvestmentLinkDialog {
  readonly investments = input.required<readonly Investment[]>();
  /** The transaction amount, unsigned, in cents; 0 while none is typed. */
  readonly amountCents = input.required<number>();
  readonly isIncome = input.required<boolean>();
  /** The link the transaction already has, to edit; absent for a new one. */
  readonly link = input<InvestmentLink | undefined>(undefined);
  readonly choose = output<InvestmentChoice>();
  readonly dismiss = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly ids = inject(IdGenerator);

  constructor() {
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>('select, input')?.focus(),
    );
  }

  protected readonly kindOptions = INVESTMENT_KIND_OPTIONS;
  protected readonly newInvestmentValue = NEW_INVESTMENT;
  protected readonly maxNameLength = MAX_NAME_LENGTH;
  protected readonly investmentId = linkedSignal(
    () => this.link()?.investmentId ?? this.investments()[0]?.id ?? NEW_INVESTMENT,
  );
  protected readonly newName = signal('');
  protected readonly newKind = signal<InvestmentKind>('stock');
  protected readonly newTracking = signal<InvestmentTracking>('trades');
  protected readonly quantity = linkedSignal(() => {
    const thousandths = this.link()?.quantityThousandths;
    return thousandths === undefined ? '' : quantityText(thousandths);
  });

  protected readonly isNew = computed(() => this.investmentId() === NEW_INVESTMENT);
  private readonly picked = computed(() =>
    this.investments().find((investment) => investment.id === this.investmentId()),
  );
  protected readonly isBalance = computed(() =>
    this.isNew() ? this.newTracking() === 'balance' : isBalanceTracked(this.picked() ?? {}),
  );
  private readonly quantityThousandths = computed(() => parseQuantityThousandths(this.quantity()));
  /** Follows the units typed, so the price that matches the amount is offered; it can be changed. */
  protected readonly price = linkedSignal(() => {
    const stored = this.link()?.unitPriceCents;
    const suggested = suggestedUnitPriceCents(this.amountCents(), this.quantityThousandths());
    if (stored !== undefined && this.quantity() === this.storedQuantity())
      return amountText(stored);
    return suggested > 0 ? amountText(suggested) : '';
  });
  private readonly priceCents = computed(() => parseAmountCents(this.price()));

  protected readonly quantityError = computed(() =>
    this.quantity().trim() !== '' && !isValidQuantity(this.quantityThousandths())
      ? 'Enter a quantity above zero, like 100 or 2.5.'
      : undefined,
  );
  protected readonly priceError = computed(() =>
    this.price().trim() !== '' && !isValidAmount(this.priceCents())
      ? 'Enter a price above zero, like 38.45.'
      : undefined,
  );
  protected readonly total = computed(() => {
    const quantity = this.quantityThousandths();
    const price = this.priceCents();
    if (!isValidQuantity(quantity) || !isValidAmount(price)) return undefined;
    return formatMoney(tradeTotalCents(quantity, price), this.locale);
  });
  protected readonly amount = computed(() => formatMoney(this.amountCents(), this.locale));
  protected readonly canChoose = computed(() => {
    if (this.isNew() && this.newName().trim() === '') return false;
    return this.isBalance() || this.total() !== undefined;
  });

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    if (!this.canChoose()) return;
    const newInvestment = this.isNew() ? this.createdInvestment() : undefined;
    const investmentId = newInvestment?.id ?? this.investmentId();
    this.choose.emit({ link: this.linkTo(investmentId), newInvestment });
  }

  private linkTo(investmentId: string): InvestmentLink {
    const quantityThousandths = this.quantityThousandths();
    const unitPriceCents = this.priceCents();
    if (this.isBalance() || quantityThousandths === undefined || unitPriceCents === undefined) {
      return { investmentId };
    }
    return { investmentId, quantityThousandths, unitPriceCents };
  }

  private createdInvestment(): Investment {
    return {
      id: this.ids.next(),
      name: this.newName().trim(),
      kind: this.newKind(),
      tracking: this.newTracking(),
    };
  }

  private storedQuantity(): string {
    const thousandths = this.link()?.quantityThousandths;
    return thousandths === undefined ? '' : quantityText(thousandths);
  }

  protected readonly valueOf = fieldValue;
}
