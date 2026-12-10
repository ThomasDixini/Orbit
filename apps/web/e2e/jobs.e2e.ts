import { expect, test } from './support/test';
import { JobsPage } from './pages/jobs.page';
import { uniqueName } from './support/finances-api';
import {
  createJob,
  createPosting,
  deletePosting,
  moveJob,
  removeOwnedSkill,
} from './support/jobs-api';

/*
 * Jobs and owned skills live in one account shared by every test, so each test tells its own apart by
 * a unique title, company or skill and never asserts on a total or a whole list. Days seeded through
 * the API lie in the past, so the move a test makes in the browser (today) is the newest one the
 * Dashboard lists.
 */
let jobs: JobsPage;

test.beforeEach(async ({ page }) => {
  jobs = new JobsPage(page);
});

test('a new job made in the form shows in Saved and survives a reload', async ({ page }) => {
  const title = uniqueName(test.info(), 'Backend Dev');
  const company = uniqueName(test.info(), 'Acme');
  await jobs.gotoApplications();

  await jobs.addJob({ title, company, initialStatus: 'Saved', skill: 'C#' });

  await expect(jobs.column('Saved').getByRole('heading', { name: title })).toBeVisible();
  await expect(jobs.card(title)).toContainText(company);
  await page.reload();
  await expect(jobs.column('Saved').getByRole('heading', { name: title })).toBeVisible();
});

test('moving a job updates its status and the Dashboard', async ({ request }) => {
  const title = uniqueName(test.info(), 'Moving Dev');
  const company = uniqueName(test.info(), 'Moves Inc');
  await createJob(request, { title, company, initialStatus: 'applied', daysAgo: 2 });
  await jobs.gotoApplications();

  await jobs.openJob(title);
  await jobs.moveTo('In review');

  await expect(jobs.column('In review').getByRole('heading', { name: title })).toBeVisible();
  await expect(jobs.column('Submitted').getByRole('heading', { name: title })).toHaveCount(0);
  await jobs.gotoDashboard();
  const moves = jobs.recentMoves.getByRole('listitem').filter({ hasText: title });
  await expect(moves.filter({ hasText: 'In review' })).toBeVisible();
});

test('an offer shows on the Dashboard', async ({ request }) => {
  const title = uniqueName(test.info(), 'Offer Dev');
  const company = uniqueName(test.info(), 'Offers Inc');
  const id = await createJob(request, { title, company, initialStatus: 'applied', daysAgo: 4 });
  await moveJob(request, id, 'inReview', 3);
  await moveJob(request, id, 'interview', 2);
  await moveJob(request, id, 'offer', 1);

  await jobs.gotoDashboard();

  await expect(jobs.offers.getByRole('listitem').filter({ hasText: company })).toBeVisible();
});

test('marking a skill as owned on the Skills page survives a reload', async ({ page, request }) => {
  const skill = uniqueName(test.info(), 'Skill').replace(' ', '-');
  const title = uniqueName(test.info(), 'Skill Dev');
  await createJob(request, {
    title,
    company: uniqueName(test.info(), 'Skills Inc'),
    initialStatus: 'saved',
    daysAgo: 1,
    requirements: [{ name: skill, level: 'required' }],
  });
  try {
    await jobs.gotoSkills();
    const toggle = jobs.skillRow(skill).getByRole('button');
    await expect(toggle).toHaveText("I don't have it");

    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' && response.url().includes('/api/owned-skills'),
    );
    await jobs.toggleOwned(skill);
    await saved;

    await expect(toggle).toHaveText('I have it');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(jobs.skillRow(skill).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  } finally {
    await removeOwnedSkill(request, skill);
  }
});

test('the Skills page adds up the market, counting a job seen on two sites once', async ({
  request,
}) => {
  const skill = uniqueName(test.info(), 'Market-Skill').replace(' ', '-');
  const job = { title: 'Market Dev', company: uniqueName(test.info(), 'Market Inc') };
  const ids = [
    await createPosting(request, {
      ...job,
      source: 'linkedIn',
      requirements: [{ name: skill, level: 'desired' }],
    }),
    await createPosting(request, {
      ...job,
      source: 'companySite',
      requirements: [{ name: skill, level: 'required' }],
    }),
  ];
  try {
    await jobs.gotoMarket();

    await expect(jobs.skillRow(skill)).toContainText('Required in 1 · desired in 0');
  } finally {
    for (const id of ids) await deletePosting(request, id);
  }
});
