import { ErrorHandler } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Clock } from '../../../core/calendar/clock';
import { FixedClock } from '../../../core/calendar/fixed-clock';
import { AccountStatementsGateway } from '../../../core/finances/account-statements-gateway';
import { FakeIncomeSplitGateway } from '../../../core/finances/fake-income-split-gateway';
import { IncomeSplitGateway } from '../../../core/finances/income-split-gateway';
import { BillsGateway } from '../../../core/finances/bills-gateway';
import { FakeAccountStatementsGateway } from '../../../core/finances/fake-account-statements-gateway';
import { FakeBillsGateway } from '../../../core/finances/fake-bills-gateway';
import {
  FakeFinanceReferencesGateway,
  FakeTransactionsGateway,
} from '../../../core/finances/fake-finances-gateways';
import {
  FinanceReferencesGateway,
  TransactionsGateway,
} from '../../../core/finances/transactions-gateway';
import { FinanceReferencesStore } from '../../../core/finances/finance-references-store';
import { Overview } from './overview';

/** Tuesday, November 3, 2026. */
const NOW = new Date(2026, 10, 3, 9, 0);

/** Swallows the errors the page reports on purpose. */
class SilentErrorHandler extends ErrorHandler {
  override handleError(): void {
    // Reported failures are part of what these tests play out.
  }
}

function render(
  bills = new FakeBillsGateway(),
  split = new FakeIncomeSplitGateway(),
): ComponentFixture<Overview> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BillsGateway, useValue: bills },
      { provide: IncomeSplitGateway, useValue: split },
      { provide: AccountStatementsGateway, useValue: new FakeAccountStatementsGateway() },
      { provide: TransactionsGateway, useValue: new FakeTransactionsGateway() },
      { provide: FinanceReferencesGateway, useValue: new FakeFinanceReferencesGateway() },
      { provide: Clock, useValue: new FixedClock(NOW) },
      { provide: ErrorHandler, useClass: SilentErrorHandler },
    ],
  });
  const fixture = TestBed.createComponent(Overview);
  fixture.detectChanges();
  return fixture;
}

function texts(fixture: ComponentFixture<Overview>, selector: string): string[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll(selector)].map(
    (node) => node.textContent?.replaceAll(/\s+/g, ' ').trim() ?? '',
  );
}

function pickColumn(fixture: ComponentFixture<Overview>, label: string): void {
  const columns = [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.chart .column'),
  ];
  columns.find((column) => column.textContent?.trim() === label)!.click();
  fixture.detectChanges();
}

function columnStates(fixture: ComponentFixture<Overview>): string[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.chart .column')].map(
    (column) => ['selected', 'dimmed'].find((state) => column.classList.contains(state)) ?? '',
  );
}

describe('Finances Overview page', () => {
  it('shows balances, open invoices and this month so far', () => {
    const fixture = render();

    expect(texts(fixture, '.stat .value')).toEqual(['R$10,028.60', 'R$286.40', 'R$0.00', 'R$0.00']);
  });

  it('draws six months of received against spent, October holding the sample month', () => {
    const fixture = render();

    const labels = texts(fixture, '.chart .month');
    const columns = (fixture.nativeElement as HTMLElement).querySelectorAll('.chart .column');
    const october = columns[labels.indexOf('Oct')].getAttribute('aria-label');
    expect([labels.length, october]).toEqual([6, 'Oct: received R$9,500.00, spent R$345.30']);
  });

  it('shows the figures of a month picked on the chart and its spending by split', () => {
    const fixture = render();

    pickColumn(fixture, 'Oct');

    expect([
      texts(fixture, '.month-detail dd'),
      texts(fixture, '[aria-label="Spending by income split"] .card-title'),
      texts(fixture, '.part .name'),
      texts(fixture, '.part .figure'),
      texts(fixture, '.outside'),
      columnStates(fixture),
    ]).toEqual([
      ['R$9,500.00', 'R$345.30', '+R$9,154.70'],
      ['Spending by income split · October'],
      ['Fixed costs', 'Leisure'],
      ['R$286.40', 'R$0.00'],
      ['Spent outside the split: R$58.90'],
      ['dimmed', 'dimmed', 'dimmed', 'dimmed', 'selected', 'dimmed'],
    ]);
  });

  it('clears the month when it is picked again, back to this month', () => {
    const fixture = render();
    pickColumn(fixture, 'Oct');

    pickColumn(fixture, 'Oct');

    expect([
      texts(fixture, '.month-detail').length,
      texts(fixture, '.month-hint'),
      texts(fixture, '[aria-label="Spending by income split"] .card-title'),
    ]).toEqual([
      0,
      ['Click a bar to see that month. Click it again to clear.'],
      ['Spending by income split · November'],
    ]);
  });

  it('says how far past its share a part went', () => {
    const split = new FakeIncomeSplitGateway({
      baseIncomeCents: 100_000,
      parts: [{ id: 'fixed', name: 'Fixed costs', percent: 10, color: 0, categoryIds: ['food'] }],
    });
    const fixture = render(new FakeBillsGateway(), split);

    pickColumn(fixture, 'Oct');

    expect(texts(fixture, '.part .over')).toEqual(['⚠ Over by R$186.40']);
  });

  it('points to the income split when there is none', () => {
    const split = new FakeIncomeSplitGateway({ baseIncomeCents: 0, parts: [] });
    const fixture = render(new FakeBillsGateway(), split);

    expect(texts(fixture, 'app-split-chart a')).toEqual(['Set up your income split']);
  });

  it('leaves a category marked as a transfer out of received, spent and the month picked', () => {
    const fixture = render();
    TestBed.inject(FinanceReferencesStore).setCategoryKind('health', 'transfer');
    fixture.detectChanges();

    pickColumn(fixture, 'Oct');

    expect([
      texts(fixture, '.chart .column')[4],
      texts(fixture, '.month-detail dd'),
      (fixture.nativeElement as HTMLElement)
        .querySelectorAll('.chart .column')[4]
        .getAttribute('aria-label'),
    ]).toEqual([
      'Oct',
      ['R$9,500.00', 'R$286.40', '+R$9,213.60'],
      'Oct: received R$9,500.00, spent R$286.40',
    ]);
  });

  it('lists what is due next, overdue first, leaving out what is paid', () => {
    const fixture = render();

    expect(texts(fixture, '[aria-label="Upcoming"] .description')).toEqual([
      'Rent',
      'Freelance job',
      'Credit card invoice',
      'Course',
    ]);
  });

  it('says when nothing was spent this month and nothing is due', () => {
    const bills = new FakeBillsGateway();
    bills.agendaToServe = { bills: [], cardInvoices: [] };
    const fixture = render(bills);

    expect(texts(fixture, '.empty')).toEqual(['Nothing to pay or receive.']);
  });

  it('offers to try again when the overview does not load', () => {
    const bills = new FakeBillsGateway();
    bills.failure = new Error('offline');
    const fixture = render(bills);

    expect(texts(fixture, 'app-load-failed')).toEqual([
      expect.stringContaining("Couldn't load your overview."),
    ]);
  });
});
