import { randomUUID } from 'node:crypto';
import { expect, test } from './support/test';
import { FinancesPage } from './pages/finances.page';
import { InvestmentsPage } from './pages/investments.page';
import { SinkingFundsPage } from './pages/sinking-funds.page';
import { isoDayOf, ownMonth, uniqueName } from './support/finances-api';

/*
 * Slots 70+ belong to transactions linked to a sinking fund or an investment. Funds and investments are
 * shared by every test, so each test tells its own apart by a unique name.
 */
const FIRST_SLOT = 70;

let finances: FinancesPage;

test.beforeEach(async ({ page }) => {
  finances = new FinancesPage(page);
});

test('an expense set aside in a sinking fund counts as what the fund really holds', async ({
  page,
  request,
}) => {
  const moment = ownMonth(test.info(), FIRST_SLOT);
  const description = uniqueName(test.info(), 'Car tax');
  const due = new Date(moment.getFullYear(), moment.getMonth() + 4, 20);
  const response = await request.put(
    `/api/sinking-funds/${randomUUID()}?today=${isoDayOf(moment, moment.getDate())}`,
    {
      data: {
        description,
        categoryId: 'housing',
        amountCents: 60000,
        schedule: { kind: 'everyMonths', intervalMonths: 6, nextDueDate: isoDayOf(due, 20) },
      },
    },
  );
  expect(response.ok()).toBe(true);
  await page.clock.setFixedTime(moment);
  await finances.goto();
  const form = await finances.fillExpense('40,00', description, 'Housing');
  await form
    .getByRole('combobox', { name: 'Set aside in a sinking fund' })
    .selectOption({ label: description });
  const saved = page.waitForResponse((answer) => answer.request().method() === 'PUT');

  await form.getByRole('button', { name: 'Add transaction' }).click();
  await saved;

  await expect(finances.row(description)).toContainText(description);
  const funds = new SinkingFundsPage(page);
  await funds.goto();
  await expect(funds.row(description)).toContainText('Set aside R$40.00 of');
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
