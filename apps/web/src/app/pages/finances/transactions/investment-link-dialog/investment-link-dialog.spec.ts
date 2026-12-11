import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Investment } from '../../../../core/finances/investments';
import { formatMoney } from '../../../../core/finances/money';
import { InvestmentLink } from '../../../../core/finances/transaction';
import { IdGenerator } from '../../../../core/ids/id-generator';
import { SequentialIdGenerator } from '../../../../core/ids/sequential-id-generator';
import { InvestmentChoice, InvestmentLinkDialog } from './investment-link-dialog';

const LOCALE = 'en-US';
const STOCK: Investment = { id: 'petr4', name: 'PETR4', kind: 'stock' };
const SAVINGS: Investment = { id: 'cdb', name: 'CDB', kind: 'fixedIncome', tracking: 'balance' };

interface Setup {
  readonly investments?: readonly Investment[];
  readonly amountCents?: number;
  readonly isIncome?: boolean;
  readonly link?: InvestmentLink;
}

function render(setup: Setup = {}): ComponentFixture<InvestmentLinkDialog> {
  TestBed.configureTestingModule({
    providers: [{ provide: IdGenerator, useValue: new SequentialIdGenerator() }],
  });
  const fixture = TestBed.createComponent(InvestmentLinkDialog);
  fixture.componentRef.setInput('investments', setup.investments ?? [STOCK, SAVINGS]);
  fixture.componentRef.setInput('amountCents', setup.amountCents ?? 38_450);
  fixture.componentRef.setInput('isIncome', setup.isIncome ?? false);
  fixture.componentRef.setInput('link', setup.link);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<InvestmentLinkDialog>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function text(fixture: ComponentFixture<InvestmentLinkDialog>): string {
  return root(fixture).textContent?.replaceAll(/\s+/g, ' ') ?? '';
}

function field<TField extends HTMLElement>(
  fixture: ComponentFixture<InvestmentLinkDialog>,
  name: string,
): TField {
  return root(fixture).querySelector<TField>(`[name="${name}"]`)!;
}

function type(fixture: ComponentFixture<InvestmentLinkDialog>, name: string, value: string): void {
  const input = field<HTMLInputElement>(fixture, name);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function pick(fixture: ComponentFixture<InvestmentLinkDialog>, value: string): void {
  const select = field<HTMLSelectElement>(fixture, 'investment');
  select.value = value;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function submitButton(fixture: ComponentFixture<InvestmentLinkDialog>): HTMLButtonElement {
  return root(fixture).querySelector<HTMLButtonElement>('button[type="submit"]')!;
}

function chosen(fixture: ComponentFixture<InvestmentLinkDialog>): InvestmentChoice[] {
  const choices: InvestmentChoice[] = [];
  fixture.componentInstance.choose.subscribe((choice) => choices.push(choice));
  return choices;
}

describe('InvestmentLinkDialog', () => {
  it('says money goes into an investment for an expense', () => {
    const fixture = render();

    expect(text(fixture)).toContain('Money put into an investment');
    expect(text(fixture)).toContain(`Amount: ${formatMoney(38_450, LOCALE)}`);
  });

  it('says money comes out of an investment for income', () => {
    const fixture = render({ isIncome: true });

    expect(text(fixture)).toContain('Money taken from an investment');
  });

  it('suggests the unit price that matches the amount and the units typed', () => {
    const fixture = render();

    type(fixture, 'quantity', '10');

    expect(field<HTMLInputElement>(fixture, 'price').value).toBe('38.45');
    expect(text(fixture)).toContain(`Purchase of ${formatMoney(38_450, LOCALE)}`);
  });

  it('links a purchase of an existing investment with its units and price', () => {
    const fixture = render();
    const choices = chosen(fixture);

    type(fixture, 'quantity', '10');
    submitButton(fixture).click();

    expect(choices).toEqual([
      {
        link: { investmentId: 'petr4', quantityBillionths: 10_000_000_000, unitPriceCents: 3_845 },
        newInvestment: undefined,
      },
    ]);
  });

  it('offers no link until the units are typed for one followed by trades', () => {
    const fixture = render();

    expect(submitButton(fixture).disabled).toBe(true);
  });

  it('records a balance-tracked investment as a deposit, without units', () => {
    const fixture = render();
    const choices = chosen(fixture);

    pick(fixture, 'cdb');
    submitButton(fixture).click();

    expect(text(fixture)).toContain(`Recorded as a deposit of ${formatMoney(38_450, LOCALE)}.`);
    expect(choices).toEqual([{ link: { investmentId: 'cdb' }, newInvestment: undefined }]);
  });

  it('records a balance-tracked investment as a withdrawal for income', () => {
    const fixture = render({ isIncome: true });

    pick(fixture, 'cdb');

    expect(text(fixture)).toContain(`Recorded as a withdrawal of ${formatMoney(38_450, LOCALE)}.`);
  });

  it('creates a new investment and links the transaction to it', () => {
    const fixture = render({ investments: [] });
    const choices = chosen(fixture);

    type(fixture, 'name', 'BTC');
    type(fixture, 'quantity', '0.5');
    submitButton(fixture).click();

    expect(choices).toEqual([
      {
        link: { investmentId: 'id-1', quantityBillionths: 500_000_000, unitPriceCents: 76_900 },
        newInvestment: { id: 'id-1', name: 'BTC', kind: 'stock', tracking: 'trades' },
      },
    ]);
  });

  it('links a slice of a bitcoin down to the billionth of a unit', () => {
    const fixture = render({ investments: [], amountCents: 1_574 });
    const choices = chosen(fixture);

    type(fixture, 'name', 'BTC');
    type(fixture, 'quantity', '0,000031485');
    submitButton(fixture).click();

    expect(choices.map((choice) => choice.link)).toEqual([
      { investmentId: 'id-1', quantityBillionths: 31_485, unitPriceCents: 49_992_060 },
    ]);
  });

  it('needs a name before linking a new investment', () => {
    const fixture = render({ investments: [] });

    type(fixture, 'quantity', '1');

    expect(submitButton(fixture).disabled).toBe(true);
  });

  it('opens on the link the transaction already has', () => {
    const link = {
      investmentId: 'petr4',
      quantityBillionths: 5_000_000_000,
      unitPriceCents: 4_000,
    };
    const fixture = render({ link });

    expect(field<HTMLInputElement>(fixture, 'quantity').value).toBe('5');
    expect(field<HTMLInputElement>(fixture, 'price').value).toBe('40.00');
  });

  it('flags units that are not a positive number', () => {
    const fixture = render();

    type(fixture, 'quantity', '-1');

    expect(text(fixture)).toContain('Enter a quantity above zero');
  });

  it('closes without linking on cancel', () => {
    const fixture = render();
    let dismissed = 0;
    fixture.componentInstance.dismiss.subscribe(() => dismissed++);

    const cancel = [...root(fixture).querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Cancel',
    )!;
    cancel.click();

    expect(dismissed).toBe(1);
  });
});
