import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { fieldValue } from '../../../../core/forms/field-value';
import {
  Account,
  FinanceCategory,
  isInvestmentCategory,
} from '../../../../core/finances/finance-references';
import { Investment, quantityText } from '../../../../core/finances/investments';
import { SinkingFund } from '../../../../core/finances/sinking-funds';
import { amountText, isValidAmount, parseAmountCents } from '../../../../core/finances/money';
import {
  InvestmentLink,
  TRANSACTION_TYPE_OPTIONS,
  Transaction,
  TransactionDraft,
  TransactionType,
  signedCents,
  typeOf,
} from '../../../../core/finances/transaction';
import {
  Bill,
  BillDraft,
  BillSettlement,
  MAX_REPEAT_COUNT,
  MIN_REPEAT_COUNT,
} from '../../../../core/finances/bills';
import {
  billKindOf,
  installmentBills,
  isValidInstallmentCount,
  monthAfter,
} from '../../../../core/finances/installment-purchase';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InvestmentChoice,
  InvestmentLinkDialog,
} from '../investment-link-dialog/investment-link-dialog';

/** The bill a new transaction pays or receives, and when and through which account. */
export interface BillLink {
  readonly billId: string;
  readonly settlement: BillSettlement;
}

type EntryMode = 'single' | 'installments';

/** A transaction that moved an investment the person created in the dialog, to store before it. */
export interface TransactionWithNewInvestment {
  readonly draft: TransactionDraft;
  readonly investment: Investment;
}

/**
 * Inline form above the transactions list: expense or income, amount, description, category,
 * account and day. Records a new transaction, or edits (and deletes) the one given in `transaction`.
 * A new one can also be paid in installments (it becomes one bill to pay or receive per month) or be
 * linked to an open bill, which it then settles. It can say where the money went: a sinking fund it
 * sets aside for, or an investment it moved (picking an investment category asks which one).
 */
@Component({
  selector: 'app-transaction-form',
  imports: [TranslatePipe, InvestmentLinkDialog],
  templateUrl: './transaction-form.html',
  styleUrl: './transaction-form.css',
})
export class TransactionForm {
  readonly categories = input.required<readonly FinanceCategory[]>();
  readonly accounts = input.required<readonly Account[]>();
  /** The day a new transaction starts on. */
  readonly defaultDate = input.required<string>();
  /** The account a new transaction starts on, usually the last one used. */
  readonly defaultAccountId = input<string>();
  /** The transaction being edited; leave unset to record a new one. */
  readonly transaction = input<Transaction | undefined>(undefined);
  /** The open bills a new transaction can be linked to. */
  readonly openBills = input<readonly Bill[]>([]);
  /** The funds the money can be set aside for. */
  readonly sinkingFunds = input<readonly SinkingFund[]>([]);
  /** The investments the money can move. */
  readonly investments = input<readonly Investment[]>([]);
  readonly save = output<TransactionDraft>();
  /** Like `save`, for a transaction that moved an investment created in the dialog. */
  readonly saveWithNewInvestment = output<TransactionWithNewInvestment>();
  readonly saveInstallments = output<BillDraft>();
  readonly settleBill = output<BillLink>();
  readonly dismiss = output();
  readonly remove = output();
  /** The edited expense was really the payment of this card's invoice. */
  readonly convertToCardPayment = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // The form opens at the top of the page, which can be far from the row that opened it: put the
    // cursor in the amount, the field typed first, so the user lands on it.
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLInputElement>('input[name="amount"]')?.focus(),
    );
  }

  protected readonly typeOptions = TRANSACTION_TYPE_OPTIONS;
  protected readonly minCount = MIN_REPEAT_COUNT;
  protected readonly maxCount = MAX_REPEAT_COUNT;
  protected readonly mode = signal<EntryMode>('single');
  protected readonly installmentCount = signal('6');
  protected readonly firstDueDate = linkedSignal(() => monthAfter(this.date()));
  protected readonly billId = signal('');
  protected readonly isEditing = computed(() => this.transaction() !== undefined);
  // Linked to the transaction so the fields refill when the form is pointed at another one.
  protected readonly type = linkedSignal<TransactionType>(() => {
    const transaction = this.transaction();
    return transaction === undefined ? 'expense' : typeOf(transaction);
  });
  protected readonly amount = linkedSignal(() => {
    const transaction = this.transaction();
    return transaction === undefined ? '' : amountText(transaction.amountCents);
  });
  protected readonly description = linkedSignal(() => this.transaction()?.description ?? '');
  protected readonly categoryId = linkedSignal(() => this.transaction()?.categoryId ?? '');
  protected readonly accountId = linkedSignal(
    () => this.transaction()?.accountId ?? this.defaultAccountId() ?? '',
  );
  protected readonly date = linkedSignal(() => this.transaction()?.date ?? this.defaultDate());
  protected readonly sinkingFundId = linkedSignal(() => this.transaction()?.sinkingFundId ?? '');
  protected readonly investmentLink = linkedSignal<InvestmentLink | undefined>(
    () => this.transaction()?.investment,
  );
  /** An investment made in the dialog, stored only once the transaction is saved. */
  protected readonly newInvestment = signal<Investment | undefined>(undefined);
  protected readonly isLinkingInvestment = signal(false);

  private readonly amountCents = computed(() => parseAmountCents(this.amount()));
  /** Said only once something was typed, so an empty new form does not open on an error. */
  protected readonly amountError = computed(() =>
    this.amount().trim() !== '' && !isValidAmount(this.amountCents())
      ? 'Enter an amount above zero, like 286.40.'
      : undefined,
  );
  protected readonly isInstallments = computed(() => this.mode() === 'installments');
  protected readonly linkableBills = computed(() =>
    this.openBills().filter((bill) => bill.kind === billKindOf(this.type())),
  );
  protected readonly linkedBill = computed(() =>
    this.linkableBills().find((bill) => bill.id === this.billId()),
  );
  protected readonly countError = computed(() =>
    this.isInstallments() && !isValidInstallmentCount(this.installmentCount())
      ? `Enter a whole number from ${MIN_REPEAT_COUNT} to ${MAX_REPEAT_COUNT}.`
      : undefined,
  );
  protected readonly canSave = computed(() => this.hasDetails() && this.hasPlace());
  protected readonly cards = computed(() =>
    this.accounts().filter((account) => account.kind === 'creditCard'),
  );
  /** An expense stored on a bank account can turn out to be a card invoice payment. */
  protected readonly canBeInvoicePayment = computed(() => {
    const stored = this.transaction();
    const account = this.accounts().find((current) => current.id === stored?.accountId);
    const isBankExpense = stored !== undefined && stored.amountCents < 0;
    return isBankExpense && account?.kind === 'bankAccount' && this.cards().length > 0;
  });
  /** Money set aside or investments only apply to a single transaction not tied to a bill. */
  protected readonly canLink = computed(() => !this.isInstallments() && this.billId() === '');
  protected readonly unsignedCents = computed(() => this.amountCents() ?? 0);
  protected readonly linkedInvestmentName = computed(() => {
    const id = this.investmentLink()?.investmentId;
    const created = this.newInvestment();
    const known = created === undefined ? this.investments() : [...this.investments(), created];
    return known.find((investment) => investment.id === id)?.name ?? '';
  });
  protected readonly linkedUnits = computed(() => {
    const thousandths = this.investmentLink()?.quantityThousandths;
    return thousandths === undefined ? '' : quantityText(thousandths);
  });
  protected readonly isPickingCard = signal(false);
  protected readonly paidCardId = linkedSignal(() => this.cards()[0]?.id ?? '');

  protected confirmCardPayment(): void {
    if (this.paidCardId() === '') return;
    this.convertToCardPayment.emit(this.paidCardId());
  }
  protected readonly submitLabel = computed(() => {
    if (this.isEditing()) return 'Save transaction';
    if (this.isInstallments()) return 'Add installments';
    return this.linkedBill() === undefined ? 'Add transaction' : 'Settle the bill';
  });

  private hasDetails(): boolean {
    return (
      this.countError() === undefined &&
      isValidAmount(this.amountCents()) &&
      this.description().trim() !== '' &&
      this.categoryId() !== ''
    );
  }

  // Installments are bills, which have no account until they are paid; the rest needs one and a day.
  private hasPlace(): boolean {
    if (this.isInstallments()) return this.firstDueDate() !== '';
    return this.accountId() !== '' && this.date() !== '';
  }

  protected pickType(type: TransactionType): void {
    this.type.set(type);
    this.billId.set('');
  }

  /** An investment category is where money moves an investment, so it asks which one. */
  protected pickCategory(categoryId: string): void {
    this.categoryId.set(categoryId);
    const category = this.categories().find((current) => current.id === categoryId);
    const isInvestment = category !== undefined && isInvestmentCategory(category);
    if (isInvestment && this.investmentLink() === undefined && this.canLink()) {
      this.isLinkingInvestment.set(true);
    }
  }

  protected linkInvestment(choice: InvestmentChoice): void {
    this.investmentLink.set(choice.link);
    this.newInvestment.set(choice.newInvestment);
    this.sinkingFundId.set('');
    this.isLinkingInvestment.set(false);
  }

  protected unlinkInvestment(): void {
    this.investmentLink.set(undefined);
    this.newInvestment.set(undefined);
  }

  protected pickMode(mode: EntryMode): void {
    this.mode.set(mode);
    this.billId.set('');
  }

  /** Takes the amount, description and category from the bill, which is what gets paid or received. */
  protected pickBill(billId: string): void {
    this.billId.set(billId);
    const bill = this.linkedBill();
    if (bill === undefined) return;
    this.amount.set(amountText(bill.amountCents));
    this.description.set(bill.description);
    this.categoryId.set(bill.categoryId);
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    const cents = this.amountCents();
    if (!this.canSave() || !isValidAmount(cents)) return;
    if (this.isInstallments()) this.emitInstallments(cents);
    else if (this.linkedBill() !== undefined) this.emitLink();
    else this.emitTransaction(cents);
  }

  private emitInstallments(totalCents: number): void {
    this.saveInstallments.emit(
      installmentBills({
        type: this.type(),
        description: this.description().trim(),
        categoryId: this.categoryId(),
        totalCents,
        count: Number(this.installmentCount()),
        firstDueDate: this.firstDueDate(),
      }),
    );
  }

  private emitLink(): void {
    this.settleBill.emit({
      billId: this.billId(),
      settlement: { date: this.date(), accountId: this.accountId() },
    });
  }

  private emitTransaction(cents: number): void {
    const draft: TransactionDraft = {
      date: this.date(),
      description: this.description().trim(),
      categoryId: this.categoryId(),
      accountId: this.accountId(),
      amountCents: signedCents(cents, this.type()),
      ...this.links(),
    };
    const investment = this.newInvestment();
    if (investment === undefined) this.save.emit(draft);
    else this.saveWithNewInvestment.emit({ draft, investment });
  }

  /** At most one of a fund or an investment; an investment wins, as picking one clears the fund. */
  private links(): Pick<TransactionDraft, 'sinkingFundId' | 'investment'> {
    const investment = this.investmentLink();
    if (investment !== undefined) return { investment };
    return this.sinkingFundId() === '' ? {} : { sinkingFundId: this.sinkingFundId() };
  }

  protected readonly valueOf = fieldValue;
}
