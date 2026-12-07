import { ErrorHandler } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clock } from '../../../../core/calendar/clock';
import { FixedClock } from '../../../../core/calendar/fixed-clock';
import { SAMPLE_FINANCE_CATEGORIES } from '../../../../core/finances/fake-finances-gateways';
import {
  FakeSinkingFundsGateway,
  SAMPLE_SINKING_FUND,
} from '../../../../core/finances/fake-sinking-funds-gateway';
import { SinkingFundsGateway } from '../../../../core/finances/sinking-funds-gateway';
import { IdGenerator } from '../../../../core/ids/id-generator';
import { SequentialIdGenerator } from '../../../../core/ids/sequential-id-generator';
import { SinkingFundsSection } from './sinking-funds-section';

/** Tuesday, November 3, 2026. */
const NOW = new Date(2026, 10, 3, 9, 0);

/** A fund whose category exists among the sample categories, so the form can save it unchanged. */
const FOOD_FUND = { ...SAMPLE_SINKING_FUND, categoryId: 'food' };

/** Swallows the errors the section reports on purpose. */
class SilentErrorHandler extends ErrorHandler {
  override handleError(): void {
    // Reported failures are part of what these tests play out.
  }
}

function fundsGateway(): FakeSinkingFundsGateway {
  const funds = new FakeSinkingFundsGateway();
  funds.overviewToServe = { funds: [FOOD_FUND], totalMonthlyCents: 10000 };
  return funds;
}

function render(funds = fundsGateway()): {
  fixture: ComponentFixture<SinkingFundsSection>;
  funds: FakeSinkingFundsGateway;
} {
  TestBed.configureTestingModule({
    providers: [
      { provide: SinkingFundsGateway, useValue: funds },
      { provide: Clock, useValue: new FixedClock(NOW) },
      { provide: IdGenerator, useValue: new SequentialIdGenerator() },
      { provide: ErrorHandler, useClass: SilentErrorHandler },
    ],
  });
  const fixture = TestBed.createComponent(SinkingFundsSection);
  fixture.componentRef.setInput('categories', SAMPLE_FINANCE_CATEGORIES);
  fixture.detectChanges();
  return { fixture, funds };
}

function element(fixture: ComponentFixture<SinkingFundsSection>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function texts(fixture: ComponentFixture<SinkingFundsSection>, selector: string): string[] {
  return [...element(fixture).querySelectorAll(selector)].map(
    (node) => node.textContent?.replaceAll(/\s+/g, ' ').trim() ?? '',
  );
}

function clickButton(fixture: ComponentFixture<SinkingFundsSection>, label: string): void {
  const buttons = [...element(fixture).querySelectorAll<HTMLButtonElement>('button')];
  buttons
    .find(
      (button) =>
        button.getAttribute('aria-label') === label || button.textContent?.trim() === label,
    )!
    .click();
  fixture.detectChanges();
}

function fill(
  fixture: ComponentFixture<SinkingFundsSection>,
  selector: string,
  value: string,
): void {
  const field = element(fixture).querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
  field.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function submit(fixture: ComponentFixture<SinkingFundsSection>, formLabel: string): void {
  element(fixture)
    .querySelector<HTMLButtonElement>(`form[aria-label="${formLabel}"] [type="submit"]`)!
    .click();
  fixture.detectChanges();
}

function fillNewFund(fixture: ComponentFixture<SinkingFundsSection>): void {
  clickButton(fixture, 'New sinking fund');
  fill(fixture, 'input[name="description"]', 'Insurance');
  fill(fixture, 'select[name="category"]', 'food');
  fill(fixture, 'input[name="amount"]', '1200');
  fill(fixture, 'select[name="kind"]', 'fixedDate');
  fill(fixture, 'input[name="month"]', '3');
  fill(fixture, 'input[name="day"]', '10');
}

describe('Sinking funds section', () => {
  it('lists the sinking funds', () => {
    const { fixture } = render();

    expect(texts(fixture, 'app-sinking-fund-list .description')).toEqual(['IPVA']);
  });

  it('saves a new fund with a generated id and closes the form', () => {
    const { fixture, funds } = render();

    fillNewFund(fixture);
    submit(fixture, 'New sinking fund');

    expect(funds.saved).toEqual([
      {
        id: 'id-1',
        today: '2026-11-03',
        draft: {
          description: 'Insurance',
          categoryId: 'food',
          amountCents: 120000,
          schedule: { kind: 'fixedDate', month: 3, day: 10 },
        },
      },
    ]);
    fixture.detectChanges();
    expect(element(fixture).querySelector('app-sinking-fund-form')).toBeNull();
  });

  it('keeps the form open and says so when the fund cannot be saved', () => {
    const funds = fundsGateway();
    const { fixture } = render(funds);

    fillNewFund(fixture);
    funds.failure = new Error('offline');
    submit(fixture, 'New sinking fund');

    expect(element(fixture).querySelector('app-sinking-fund-form')).not.toBeNull();
    expect(texts(fixture, '[role="alert"]')).toEqual(['Could not save the sinking fund.']);
  });

  it('edits a fund under its own id', () => {
    const { fixture, funds } = render();

    clickButton(fixture, 'Edit IPVA');
    fill(fixture, 'input[name="amount"]', '1300');
    submit(fixture, 'Edit sinking fund');

    expect([funds.saved[0].id, funds.saved[0].draft.amountCents]).toEqual(['ipva', 130000]);
  });

  it('deletes a fund', () => {
    const { fixture, funds } = render();

    clickButton(fixture, 'Delete sinking fund IPVA');

    expect(funds.deleted).toEqual(['ipva']);
  });

  it('starts the next cycle from zero when asked', () => {
    const funds = fundsGateway();
    const pendingClosure = {
      dueDate: '2026-01-15',
      amountCents: 120000,
      heldCents: 150000,
      surplusCents: 30000,
    };
    funds.overviewToServe = { funds: [{ ...FOOD_FUND, pendingClosure }], totalMonthlyCents: 10000 };
    const { fixture } = render(funds);

    clickButton(fixture, 'Start from zero');

    expect(funds.decided).toEqual([{ id: 'ipva', dueDate: '2026-01-15', choice: 'reset' }]);
  });

  it('offers to try again when the funds do not load', () => {
    const funds = fundsGateway();
    funds.failure = new Error('offline');
    const { fixture } = render(funds);

    expect(texts(fixture, 'app-load-failed')).toEqual([
      expect.stringContaining('Could not load the sinking funds.'),
    ]);
  });
});
