import { expect, test } from './support/test';
import { InvestmentsPage } from './pages/investments.page';
import { ownMonth, uniqueName } from './support/finances-api';

/*
 * The portfolio is one for the whole app, so each test tells its own investment apart by a unique name
 * and never reads the totals. The clock is fixed so purchases are dated in a month of their own.
 */
const FIRST_SLOT = 50;

let investments: InvestmentsPage;

test.beforeEach(async ({ page }) => {
  investments = new InvestmentsPage(page);
});

test('the Investments tab opens the page', async ({ page }) => {
  await page.goto('/finances/transactions');

  await page.getByRole('link', { name: 'Investments' }).click();

  await expect(page).toHaveURL(/\/finances\/investments$/);
  await expect(investments.title).toHaveText('Investments');
});

test('a purchase is valued at the typed price and kept after a reload', async ({ page }) => {
  const name = uniqueName(test.info(), 'PETR');
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT));
  await investments.goto();

  await investments.addInvestment(name, '12,00');
  await investments.trade(name, 'Buy', '10', '10,00');

  const holding = investments.holding(name);
  await expect(holding.getByRole('cell').nth(0)).toHaveText('10');
  await expect(holding.getByRole('cell').nth(1)).toHaveText('R$10.00');
  await expect(holding).toContainText('R$120.00');
  await expect(holding).toContainText('+R$20.00 (+20.00%)');
  await page.reload();
  await expect(investments.holding(name)).toContainText('+R$20.00 (+20.00%)');
  expect(await investments.horizontalOverflow()).toBe(0);
});

test('selling more than was held is refused and the form stays open', async ({ page }) => {
  const name = uniqueName(test.info(), 'ITSA');
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 1));
  await investments.goto();
  await investments.addInvestment(name, '10,00');
  await investments.trade(name, 'Buy', '5', '10,00');
  await expect(investments.holding(name).getByRole('cell').first()).toHaveText('5');

  await investments.trade(name, 'Sell', '50', '10,00');

  await expect(page.getByRole('form', { name: `Trade ${name}` })).toBeVisible();
  await expect(investments.holding(name).getByRole('cell').first()).toHaveText('5');
});

test('proventos are listed with the movements and a purchase can be deleted', async ({ page }) => {
  const name = uniqueName(test.info(), 'MXRF');
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 2));
  await investments.goto();
  await investments.addInvestment(name, '10,00');
  await investments.trade(name, 'Buy', '3', '10,00');
  await expect(investments.holding(name).getByRole('cell').first()).toHaveText('3');

  await investments.addIncome(name, '4,50');

  await expect(investments.movements(name)).toHaveCount(2);
  await expect(investments.movements(name).filter({ hasText: 'Dividend' })).toContainText(
    '+R$4.50',
  );
  const deleted = page.waitForResponse(
    (response) => response.request().method() === 'DELETE' && response.ok(),
  );
  await page.getByRole('button', { name: `Delete Buy 3 of ${name}` }).click();
  await deleted;
  await expect(investments.movements(name)).toHaveCount(1);
  await expect(investments.holding(name).getByRole('cell').first()).toHaveText('0');
});

test('a typed rate is listed for its month, kept after a reload and can be deleted', async ({
  page,
}) => {
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 4));
  await investments.goto();

  await investments.addRate('IPCA (per month)', '0,52');

  await expect(investments.rates('IPCA (per month)')).toContainText('0.52%');
  await page.reload();
  await investments.openAnalysis();
  await expect(investments.rates('IPCA (per month)')).toContainText('0.52%');
  const deleted = page.waitForResponse(
    (response) => response.request().method() === 'DELETE' && response.ok(),
  );
  await investments
    .rates('IPCA (per month)')
    .getByRole('button', { name: /^Delete/ })
    .click();
  await deleted;
  await expect(investments.rates('IPCA (per month)')).toHaveCount(0);
  expect(await investments.horizontalOverflow()).toBe(0);
});

test('two fundamental analyses of an investment are kept apart and compared', async ({ page }) => {
  const name = uniqueName(test.info(), 'TOTS');
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 5));
  await investments.goto();
  await investments.addInvestment(name, '30,00');
  await investments.trade(name, 'Buy', '1', '30,00');
  await expect(investments.holding(name).getByRole('cell').first()).toHaveText('1');

  await investments.addAnalysis(name, '2026-01-02', {
    'company.thesis': 'ERP leader',
    'company.roe': '18',
    'company.marketRisks': 'A new entrant',
  });
  await investments.addAnalysis(name, '2026-06-01', { 'company.roe': '21' });

  await expect(investments.analyses()).toHaveCount(2);
  await page.reload();
  await investments.openFundamentals();
  await investments.pickAnalysed(name);
  await expect(investments.analyses()).toHaveCount(2);
  await expect(investments.analyses().first()).toContainText('ERP leader');
  await page.getByRole('button', { name: 'Compare analyses' }).click();
  const roe = page.locator('tr.metric[data-key="roe"]');
  await expect(roe).toContainText('18%');
  await expect(roe).toContainText('21%');
  await expect(roe).toContainText('+3 p.p.');
  expect(await investments.horizontalOverflow()).toBe(0);
});

test('an investment keeps its risk rating and the notes written about it', async ({ page }) => {
  const name = uniqueName(test.info(), 'BBAS');
  const note = `${name} has a solid balance sheet`;
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 3));
  await investments.goto();
  await investments.addInvestment(name, '10,00');
  await investments.trade(name, 'Buy', '2', '10,00');
  await expect(investments.holding(name).getByRole('cell').first()).toHaveText('2');

  await investments.setRisk(name, 'High risk');
  await investments.addNote(name, note);

  await expect(investments.notes(note)).toHaveCount(1);
  await investments.openPortfolio();
  await expect(investments.holding(name)).toContainText('High risk');
  await page.reload();
  await expect(investments.holding(name)).toContainText('High risk');
  await investments.openAnalysis();
  await expect(investments.notes(note)).toHaveCount(1);
  expect(await investments.horizontalOverflow()).toBe(0);
});

test('two assets picked together are followed side by side', async ({ page }) => {
  const first = uniqueName(test.info(), 'WEGE');
  const second = uniqueName(test.info(), 'EGIE');
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 6));
  await investments.goto();
  for (const name of [first, second]) {
    await investments.addInvestment(name, '10,00');
    await investments.trade(name, 'Buy', '1', '10,00');
    await expect(investments.holding(name).getByRole('cell').first()).toHaveText('1');
  }

  await page.getByRole('button', { name: `Select ${first}` }).click();
  await page.getByRole('button', { name: `Select ${second}` }).click();

  // The card names them in the order of the table, which depends on their values.
  const card = page.getByText(/^Current value · /);
  await expect(card).toContainText(first);
  await expect(card).toContainText(second);
  await expect(investments.movements(first)).toHaveCount(1);
  await expect(investments.movements(second)).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Movements' }).getByRole('listitem')).toHaveCount(
    2,
  );
  expect(await investments.horizontalOverflow()).toBe(0);
});
