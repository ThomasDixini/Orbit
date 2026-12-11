import { ErrorHandler, LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clock } from '../../../core/calendar/clock';
import { FixedClock } from '../../../core/calendar/fixed-clock';
import { FakeInvestmentAnalysesGateway } from '../../../core/finances/fake-investment-analyses-gateway';
import { FakeInvestmentNotesGateway } from '../../../core/finances/fake-investment-notes-gateway';
import {
  FakeInvestmentsGateway,
  SAMPLE_PORTFOLIO,
} from '../../../core/finances/fake-investments-gateway';
import { FakePeriodRatesGateway } from '../../../core/finances/fake-period-rates-gateway';
import { InvestmentAnalysesGateway } from '../../../core/finances/investment-analyses-gateway';
import { InvestmentNotesGateway } from '../../../core/finances/investment-notes-gateway';
import { Portfolio } from '../../../core/finances/investments';
import { InvestmentsGateway } from '../../../core/finances/investments-gateway';
import { PeriodRatesGateway } from '../../../core/finances/period-rates-gateway';
import { IdGenerator } from '../../../core/ids/id-generator';
import { SequentialIdGenerator } from '../../../core/ids/sequential-id-generator';
import { Investments } from './investments';

/** Tuesday, November 3, 2026. */
const NOW = new Date(2026, 10, 3, 9, 0);

class SilentErrorHandler extends ErrorHandler {
  override handleError(): void {
    // Reported failures are part of what these tests play out.
  }
}

/** Lets the store's promises settle (they are not tracked by the fixture), then redraws. */
async function flush(fixture: ComponentFixture<Investments>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();
}

async function render(portfolio: Portfolio): Promise<{
  fixture: ComponentFixture<Investments>;
  gateway: FakeInvestmentsGateway;
}> {
  const gateway = new FakeInvestmentsGateway();
  gateway.portfolioToServe = portfolio;
  TestBed.configureTestingModule({
    providers: [
      { provide: InvestmentsGateway, useValue: gateway },
      { provide: InvestmentNotesGateway, useValue: new FakeInvestmentNotesGateway() },
      { provide: InvestmentAnalysesGateway, useValue: new FakeInvestmentAnalysesGateway() },
      { provide: PeriodRatesGateway, useValue: new FakePeriodRatesGateway() },
      { provide: LOCALE_ID, useValue: 'en-US' },
      { provide: Clock, useValue: new FixedClock(NOW) },
      { provide: IdGenerator, useValue: new SequentialIdGenerator() },
      { provide: ErrorHandler, useClass: SilentErrorHandler },
    ],
  });
  const fixture = TestBed.createComponent(Investments);
  fixture.detectChanges();
  await flush(fixture);
  return { fixture, gateway };
}

function texts(fixture: ComponentFixture<Investments>, selector: string): string[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll(selector)].map(
    (node) => node.textContent?.replaceAll(/\s+/g, ' ').trim() ?? '',
  );
}

async function clickButton(fixture: ComponentFixture<Investments>, label: string): Promise<void> {
  const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
  buttons
    .find(
      (button) =>
        button.getAttribute('aria-label') === label || button.textContent?.trim() === label,
    )!
    .click();
  fixture.detectChanges();
  await flush(fixture);
}

function fill(fixture: ComponentFixture<Investments>, selector: string, value: string): void {
  const field = (fixture.nativeElement as HTMLElement).querySelector<
    HTMLInputElement | HTMLSelectElement
  >(selector)!;
  field.value = value;
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
  field.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

async function submit(fixture: ComponentFixture<Investments>, formLabel: string): Promise<void> {
  (fixture.nativeElement as HTMLElement)
    .querySelector<HTMLButtonElement>(`form[aria-label="${formLabel}"] [type="submit"]`)!
    .click();
  fixture.detectChanges();
  await flush(fixture);
}

const CDB = { id: 'cdb', name: 'CDB Demo', kind: 'fixedIncome' as const };
const CAIXINHA = {
  id: 'caixinha',
  name: 'Caixinha Nubank',
  kind: 'fixedIncome' as const,
  tracking: 'balance' as const,
};

const WITH_SOLD_CDB: Portfolio = {
  ...SAMPLE_PORTFOLIO,
  lines: [
    ...SAMPLE_PORTFOLIO.lines,
    { investment: CDB, quantityBillionths: 0, costCents: 0, valueCents: 0, incomeCents: 879 },
  ],
  trades: [
    ...SAMPLE_PORTFOLIO.trades,
    {
      id: 'buy-cdb',
      investmentId: 'cdb',
      date: '2025-01-08',
      kind: 'buy',
      quantityBillionths: 15_000_000_000_000,
      unitPriceCents: 1,
    },
    {
      id: 'sell-cdb',
      investmentId: 'cdb',
      date: '2026-07-10',
      kind: 'sell',
      quantityBillionths: 15_000_000_000_000,
      unitPriceCents: 1,
    },
  ],
};

const WITH_CAIXINHA: Portfolio = {
  ...SAMPLE_PORTFOLIO,
  lines: [
    ...SAMPLE_PORTFOLIO.lines,
    {
      investment: CAIXINHA,
      quantityBillionths: 1_000_000_000,
      costCents: 325_751,
      valueCents: 333_807,
      gainCents: 8_056,
      incomeCents: 0,
    },
  ],
  balanceEntries: [
    {
      id: 'opening',
      investmentId: 'caixinha',
      date: '2025-12-01',
      kind: 'opening',
      amountCents: 237_351,
    },
    {
      id: 'deposit',
      investmentId: 'caixinha',
      date: '2025-12-09',
      kind: 'deposit',
      amountCents: 88_400,
    },
    {
      id: 'yield',
      investmentId: 'caixinha',
      date: '2025-12-31',
      kind: 'yield',
      amountCents: 4_024,
    },
    {
      id: 'tax',
      investmentId: 'caixinha',
      date: '2025-12-31',
      kind: 'incomeTax',
      amountCents: 600,
    },
  ],
};

describe('Investments page: sold investments', () => {
  it('leaves an investment that was sold out of the assets and keeps its movements', async () => {
    const { fixture } = await render(WITH_SOLD_CDB);

    expect(texts(fixture, 'tr.holding .name')).toEqual(['PETR4', 'XPML11']);
    expect(texts(fixture, '.movement .name').filter((text) => text.includes('CDB Demo'))).toEqual([
      expect.stringContaining('Sell 15000'),
      expect.stringContaining('Buy 15000'),
    ]);
  });

  it('offers to show the sold ones, and hides them again', async () => {
    const { fixture } = await render(WITH_SOLD_CDB);

    await clickButton(fixture, 'Show closed investments (1)');
    const shown = texts(fixture, 'tr.holding .name');
    await clickButton(fixture, 'Hide closed investments');

    expect([shown, texts(fixture, 'tr.holding .name')]).toEqual([
      ['PETR4', 'XPML11', 'CDB Demo'],
      ['PETR4', 'XPML11'],
    ]);
  });

  it('has no such button when nothing was sold', async () => {
    const { fixture } = await render(SAMPLE_PORTFOLIO);

    expect(texts(fixture, '.closed-toggle')).toEqual([]);
  });
});

describe('Investments page: investments followed by balance', () => {
  it('shows an investment followed by balance without units or price, and with a statement line button', async () => {
    const { fixture } = await render(WITH_CAIXINHA);

    const row = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'tr.holding[data-kind="fixedIncome"]',
    )!;

    expect([
      row.querySelector('.name')?.textContent?.trim(),
      row.querySelector('td[colspan="3"]')?.textContent?.trim(),
      [...row.querySelectorAll('.actions button')].map((button) => button.textContent?.trim()),
    ]).toEqual(['Caixinha Nubank', 'Followed by balance', ['Statement line', 'Edit']]);
  });

  it('shows the monthly statement and the two histories', async () => {
    const { fixture } = await render(WITH_CAIXINHA);

    expect([
      texts(fixture, 'app-balance-statement tbody tr th').filter(
        (month) => month === 'December 2025',
      ),
      texts(fixture, 'app-balance-history .card-title'),
      texts(fixture, 'app-balance-history .name'),
    ]).toEqual([
      ['December 2025'],
      ['Deposits and withdrawals', 'Yield and what is taken out of it'],
      [
        'Dec 9 · Caixinha Nubank · Deposit',
        'Dec 1 · Caixinha Nubank · Opening balance',
        'Dec 31 · Caixinha Nubank · Yield',
        'Dec 31 · Caixinha Nubank · Income tax (IR)',
      ],
    ]);
  });

  it('shows no statement when no investment is followed by balance', async () => {
    const { fixture } = await render(SAMPLE_PORTFOLIO);

    expect(texts(fixture, 'app-balance-statement, app-balance-history')).toEqual([]);
  });

  it('records a statement line for the investment and reads the portfolio again', async () => {
    const { fixture, gateway } = await render(WITH_CAIXINHA);

    await clickButton(fixture, 'Add a statement line to Caixinha Nubank');
    fill(fixture, 'select[name="kind"]', 'yield');
    fill(fixture, 'input[name="amount"]', '46,32');
    fill(fixture, 'input[name="date"]', '2026-01-31');
    await submit(fixture, 'Statement line of Caixinha Nubank');

    expect([gateway.savedBalanceEntries, gateway.askedDays.length]).toEqual([
      [
        {
          id: 'id-1',
          draft: {
            investmentId: 'caixinha',
            date: '2026-01-31',
            kind: 'yield',
            amountCents: 4632,
          },
        },
      ],
      2,
    ]);
  });

  it('deletes a statement line', async () => {
    const { fixture, gateway } = await render(WITH_CAIXINHA);

    await clickButton(fixture, 'Delete Yield of Caixinha Nubank');

    expect(gateway.deletedBalanceEntries).toEqual(['yield']);
  });

  it('adds an investment followed by balance, with no price to type', async () => {
    const { fixture, gateway } = await render(SAMPLE_PORTFOLIO);

    await clickButton(fixture, 'Add investment');
    fill(fixture, 'input[name="name"]', 'RDB Nubank');
    fill(fixture, 'select[name="kind"]', 'fixedIncome');
    const checkbox = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[name="tracking"]',
    )!;
    checkbox.click();
    fixture.detectChanges();
    const priceHidden =
      (fixture.nativeElement as HTMLElement).querySelector('input[name="price"]') === null;
    await submit(fixture, 'New investment');

    expect(priceHidden).toBe(true);
    expect(gateway.savedInvestments).toEqual([
      {
        id: 'id-1',
        draft: expect.objectContaining({
          name: 'RDB Nubank',
          kind: 'fixedIncome',
          price: undefined,
          tracking: 'balance',
        }),
      },
    ]);
  });
});

describe('Investments page: histories of a selection', () => {
  it('leaves out the statement and histories of investments not picked', async () => {
    const { fixture } = await render(WITH_CAIXINHA);

    await clickButton(fixture, 'Stock');

    expect(texts(fixture, 'app-balance-statement, app-balance-history')).toEqual([]);
  });

  it('adds up the histories of the investments picked together in the charts', async () => {
    const point = (valueCents: number, returnPercent: number) => ({
      valueCents,
      appliedCents: 1000,
      returnPercent,
      cdiPercent: 0,
    });
    const history = [
      { month: '2026-09', ...point(1000, 0) },
      { month: '2026-10', ...point(1100, 10) },
    ];
    const { fixture } = await render({
      ...WITH_CAIXINHA,
      investmentHistories: { caixinha: history, petr4: history },
    });

    await clickButton(fixture, 'Select Caixinha Nubank');
    await clickButton(fixture, 'Select PETR4');

    expect(texts(fixture, '.stat .value')[2]).toBe('+10.00%');
  });
});

describe('Investments page: charts of one investment', () => {
  const WITH_HISTORY: Portfolio = {
    ...WITH_CAIXINHA,
    investmentHistories: {
      caixinha: [
        {
          month: '2026-10',
          valueCents: 1000,
          appliedCents: 900,
          returnPercent: 11.11,
          cdiPercent: 1,
        },
        {
          month: '2026-11',
          valueCents: 1100,
          appliedCents: 900,
          returnPercent: 22.22,
          cdiPercent: 2,
        },
      ],
    },
  };

  it('draws the charts of the investment picked from its own history', async () => {
    const { fixture } = await render(WITH_HISTORY);
    const before = texts(fixture, 'app-line-chart:nth-of-type(2) .empty');

    await clickButton(fixture, 'Select Caixinha Nubank');

    expect([before, texts(fixture, 'app-line-chart:nth-of-type(2) .empty')]).toEqual([
      ['No history yet.'],
      [],
    ]);
  });
});

describe('Investments page: a sold investment picked on its own', () => {
  it('can be picked and then lists only its own movements', async () => {
    const { fixture } = await render(WITH_SOLD_CDB);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-asset-picker .toggle')!
      .click();
    fixture.detectChanges();
    const options = texts(fixture, 'app-asset-picker label');

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLInputElement>('app-asset-picker input[value="cdb"]')!
      .click();
    await flush(fixture);

    expect([
      options.includes('CDB Demo · sold'),
      texts(fixture, '.movement .name').map((text) => text.replace(/^.* · CDB Demo · /, '')),
    ]).toEqual([true, ['Sell 15000', 'Buy 15000']]);
  });
});

describe('Investments page: monthly appreciation', () => {
  it('shows the appreciation of the months once the API sends the histories', async () => {
    const { fixture } = await render({
      ...WITH_CAIXINHA,
      investmentHistories: {
        caixinha: [
          {
            month: '2026-10',
            valueCents: 1000,
            appliedCents: 900,
            returnPercent: 0,
            cdiPercent: 0,
          },
        ],
      },
    });

    expect(texts(fixture, 'app-monthly-appreciation tbody tr th')).toEqual(['October 2026']);
  });

  it('is not shown without histories', async () => {
    const { fixture } = await render(WITH_CAIXINHA);

    expect(texts(fixture, 'app-monthly-appreciation')).toEqual([]);
  });
});

describe('Investments page: what the return is compared with', () => {
  const WITH_CDI: Portfolio = {
    ...SAMPLE_PORTFOLIO,
    history: [
      { month: '2026-09', valueCents: 1000, appliedCents: 1000, returnPercent: 0, cdiPercent: 0 },
      { month: '2026-10', valueCents: 1100, appliedCents: 1000, returnPercent: 10, cdiPercent: 1 },
    ],
    cdiMonthly: [
      { month: '2026-09', percent: 1 },
      { month: '2026-10', percent: 1 },
    ],
  };

  function legends(fixture: ComponentFixture<Investments>): string[] {
    return texts(fixture, 'app-line-chart:nth-of-type(2) .legend li');
  }

  it('starts with the CDI on your money and offers the CDI itself, the Selic and the IPCA', async () => {
    const { fixture } = await render(WITH_CDI);

    expect([legends(fixture), texts(fixture, '.compare .ui-chip')]).toEqual([
      ['Your investments', 'CDI on your money'],
      ['CDI on your money', 'CDI', 'Selic', 'IPCA'],
    ]);
  });

  it('draws the CDI itself once picked, and drops a line that is switched off', async () => {
    const { fixture } = await render(WITH_CDI);

    await clickButton(fixture, 'CDI');
    const withCdi = legends(fixture);
    await clickButton(fixture, 'CDI on your money');

    expect([withCdi, legends(fixture)]).toEqual([
      ['Your investments', 'CDI on your money', 'CDI'],
      ['Your investments', 'CDI'],
    ]);
  });

  it('says which picked comparisons have no rates yet, and stops once they are switched off', async () => {
    const { fixture } = await render(WITH_CDI);
    const noted = texts(fixture, '.compare-note');

    await clickButton(fixture, 'Selic');
    await clickButton(fixture, 'IPCA');

    expect([noted, texts(fixture, '.compare-note')]).toEqual([
      [
        'No rates typed for Selic, IPCA in this period. Type them month by month in the Analysis tab.',
      ],
      [],
    ]);
  });

  it('takes the person to where the rates of their own are typed', async () => {
    const { fixture } = await render(WITH_CDI);

    await clickButton(fixture, 'Add your own rate');

    expect(texts(fixture, 'app-period-rates .title')).toEqual(['Period rates']);
  });
});
