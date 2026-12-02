import { expect, test } from './support/test';
import { IncomeSplitPage } from './pages/income-split.page';
import {
  createAccount,
  createFinanceCategory,
  createTransaction,
  isoDayOf,
  ownMonth,
  uniqueName,
} from './support/finances-api';

/*
 * Slots 0–3 belong to the Transactions tests and 10–12 to Banks & Cards: a purchase recorded here in
 * one of their months would change the totals they check.
 */
const FIRST_SLOT = 20;

let split: IncomeSplitPage;

test.beforeEach(async ({ page }) => {
  split = new IncomeSplitPage(page);
});

test('the Income split tab opens the page', async ({ page }) => {
  await page.goto('/finances/transactions');

  // Scoped to the tabs: the Transactions setup hint links to the same page.
  await page
    .getByRole('navigation', { name: 'Module sections' })
    .getByRole('link', { name: 'Income split' })
    .click();

  await expect(page).toHaveURL(/\/finances\/income-split$/);
  await expect(split.title).toHaveText('Income split');
});

/*
 * The split is one plan for the whole app, so the tests that save it run one after another and on one
 * browser project only: the two projects would otherwise overwrite each other's plan.
 */
test.describe('saving the plan', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(() => {
    test.skip(test.info().project.name !== 'desktop', 'one shared plan');
  });

  test('a template with a base income is kept after a reload', async ({ page }) => {
    await split.goto();

    await split.applyTemplate('50 · 30 · 20');
    await split.baseIncome.fill('9500');
    await expect(split.status).toHaveText('100% assigned');
    const saved = page.waitForResponse((response) => response.request().method() === 'PUT');
    await split.saveButton.click();
    await saved;
    await expect(split.saveButton).toBeDisabled();
    await page.reload();

    await expect(split.baseIncome).toHaveValue('9500.00');
    await expect(split.status).toHaveText('100% assigned');
    await expect(split.part('Needs').getByLabel('Amount of Needs per month')).toHaveValue(
      '4750.00',
    );
  });

  test('editing a saved plan says what is left and saves the new percentages', async ({ page }) => {
    await split.goto();
    await split.part('Wants').getByLabel('Percentage number of Wants').fill('20');

    await expect(split.status).toContainText('10% left');
    const saved = page.waitForResponse((response) => response.request().method() === 'PUT');
    await split.saveButton.click();
    await saved;
    await expect(split.saveButton).toBeDisabled();
    await page.reload();

    await expect(split.status).toContainText('10% left');
  });

  // The amount is the exact one: the percentage shown is only that amount rounded to two decimals.
  test('an amount typed sets the percentage and stays as typed', async () => {
    await split.goto();
    await split.applyTemplate('50 · 30 · 20');
    await split.baseIncome.fill('2850');
    await expect(split.status).toHaveText('100% assigned');
    const amount = split.part('Needs').getByLabel('Amount of Needs per month');
    await amount.fill('400');
    await split.part('Wants').getByLabel('Amount of Wants per month').click();

    await expect(amount).toHaveValue('400.00');
    await expect(split.part('Needs').getByLabel('Percentage number of Needs')).toHaveValue('14.04');
    await expect(split.status).toContainText('35.96% left');
  });

  // Typed key by key: the field is unreadable halfway through "14.", which must not reset it.
  test('a percentage with decimals is typed, saved and counted', async ({ page }) => {
    await split.goto();
    await split.applyTemplate('50 · 30 · 20');
    await split.baseIncome.fill('2850');
    // The template swaps the rows: typing before they are on screen would reach the old ones.
    await expect(split.status).toHaveText('100% assigned');
    const field = split.part('Needs').getByLabel('Percentage number of Needs');
    await field.fill('');

    await field.pressSequentially('14.03');
    await expect(split.part('Needs').getByLabel('Amount of Needs per month')).toHaveValue('399.86');
    const saved = page.waitForResponse((response) => response.request().method() === 'PUT');
    await split.saveButton.click();
    await saved;
    await page.reload();

    await expect(field).toHaveValue('14.03');
    await expect(split.status).toContainText('35.97% left');
  });

  // Its own month (slot +3), so the move does not show in the months the other tests read.
  test('what is left of a part moves to another for the month, and is undone', async ({ page }) => {
    await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 3));
    await split.goto();
    await split.applyTemplate('50 · 30 · 20');
    await split.baseIncome.fill('1000');
    await expect(split.status).toHaveText('100% assigned');
    const saved = page.waitForResponse((response) => response.request().method() === 'PUT');
    await split.saveButton.click();
    await saved;
    await expect(split.saveButton).toBeDisabled();

    await split.comparison.getByRole('button', { name: 'Move what is left of Wants' }).click();
    await split.comparison.getByLabel('Amount to move (R$)').fill('100');
    const stored = page.waitForResponse(
      (response) =>
        response.url().includes('/api/income-split/moves/') &&
        response.request().method() === 'PUT',
    );
    await split.comparison.getByRole('button', { name: 'Move', exact: true }).click();
    await stored;
    await page.reload();

    await expect(split.comparison).toContainText('+R$100.00 moved in');
    await expect(split.comparison).toContainText('−R$100.00 moved out');
    await expect(split.comparison).toContainText('Wants → Needs · R$100.00');
    await split.comparison.getByRole('button', { name: /^Undo move from Wants/ }).click();
    await expect(split.comparison).not.toContainText('moved in');
  });
});

test('spending in a part category shows against what was planned', async ({ page, request }) => {
  const moment = ownMonth(test.info(), FIRST_SLOT);
  const categoryName = uniqueName(test.info(), 'Courses');
  const categoryId = await createFinanceCategory(request, categoryName);
  const accountName = uniqueName(test.info(), 'Bank');
  const accountId = await createAccount(request, {
    name: accountName,
    kind: 'bankAccount',
    openingBalanceCents: 0,
  });
  await createTransaction(request, {
    date: isoDayOf(moment, 4),
    description: 'Course fee',
    categoryId,
    accountId,
    amountCents: -25000,
  });
  await page.clock.setFixedTime(moment);
  await split.goto();

  await split.applyTemplate('50 · 30 · 20');
  await split.baseIncome.fill('1000');
  await split.assignCategory('Wants', categoryName);

  const wants = split.comparison.getByRole('listitem').filter({ hasText: 'Wants' });
  await expect(wants).toContainText('83% used');
  await expect(wants).toContainText('R$250.00');
  await expect(wants).toContainText('of R$300.00');
});

test('a category can be created, renamed and deleted', async ({ page }) => {
  const created = uniqueName(test.info(), 'Gym');
  const renamed = uniqueName(test.info(), 'Fitness');
  await split.goto();

  await split.addCategory(created);
  await expect(split.categoryItem(created)).toBeVisible();
  await page.reload();
  await expect(split.categoryItem(created)).toBeVisible();

  await split.categories.getByRole('button', { name: `Rename ${created}` }).click();
  await split.categories.getByLabel('Category name').fill(renamed);
  await split.categories.getByRole('button', { name: 'Save' }).click();
  await expect(split.categoryItem(renamed)).toBeVisible();

  await split.categories.getByRole('button', { name: `Delete ${renamed}` }).click();
  await expect(split.categoryItem(renamed)).toHaveCount(0);
  await page.reload();
  await expect(split.categoryItem(renamed)).toHaveCount(0);
});

test('a category with transactions cannot be deleted and comes back with a notice', async ({
  page,
  request,
}) => {
  const moment = ownMonth(test.info(), FIRST_SLOT + 1);
  const categoryName = uniqueName(test.info(), 'Pets');
  const categoryId = await createFinanceCategory(request, categoryName);
  const accountId = await createAccount(request, {
    name: uniqueName(test.info(), 'Bank'),
    kind: 'bankAccount',
    openingBalanceCents: 0,
  });
  await createTransaction(request, {
    date: isoDayOf(moment, 6),
    description: 'Vet',
    categoryId,
    accountId,
    amountCents: -9000,
  });
  await split.goto();

  await split.categories.getByRole('button', { name: `Delete ${categoryName}` }).click();

  await expect(split.categoryItem(categoryName)).toBeVisible();
  await expect(page.getByText(/Not saved:.*no transactions/)).toBeVisible();
});

test('the page fits a phone screen without sideways scrolling', async ({ page }) => {
  await page.clock.setFixedTime(ownMonth(test.info(), FIRST_SLOT + 2));
  await split.goto();
  await split.applyTemplate('60 · 20 · 10 · 10');
  await expect(split.parts).toBeVisible();

  expect(await split.horizontalOverflow()).toBe(0);
});
