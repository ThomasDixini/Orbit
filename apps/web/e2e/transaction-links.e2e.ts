import { expect, test } from './support/test';
import { FinancesPage } from './pages/finances.page';
import { InvestmentsPage } from './pages/investments.page';
import { ownMonth, uniqueName } from './support/finances-api';

/*
 * Slots 70+ belong to transactions linked to an investment. Investments are
 * shared by every test, so each test tells its own apart by a unique name.
 */
const FIRST_SLOT = 70;

let finances: FinancesPage;

test.beforeEach(async ({ page }) => {
  finances = new FinancesPage(page);
});

test('an expense marked as an investment records the purchase on the Investments page', async ({
  page,
}) => {
  const name = uniqueName(test.info(), 'BTC');
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 1));
  await finances.goto();
  const form = await finances.fillExpense('500,00', `Bought ${name}`, 'Housing');
  await finances.linkNewInvestment(name, '2');
  const saved = page.waitForResponse(
    (answer) =>
      answer.request().method() === 'PUT' &&
      new URL(answer.url()).pathname.startsWith('/api/transactions/'),
  );

  await form.getByRole('button', { name: 'Add transaction' }).click();
  await saved;

  const investments = new InvestmentsPage(page);
  await investments.goto();
  await expect(investments.holding(name).getByRole('cell').nth(0)).toHaveText('2');
  await expect(investments.movements(name).first()).toContainText('From a transaction');
});
