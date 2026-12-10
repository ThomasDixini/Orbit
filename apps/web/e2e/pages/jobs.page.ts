import { Locator, Page } from '@playwright/test';

/** What the New job form fills in; one requirement is enough to tell the jobs apart. */
export interface JobFormInput {
  readonly title: string;
  readonly company: string;
  readonly initialStatus: 'Saved' | 'Submitted' | 'In review' | 'Interview' | 'Offer' | 'Rejected';
  readonly skill: string;
}

/** Page object for the Job Search module: Dashboard, Applications and Skills. */
export class JobsPage {
  readonly newJobButton: Locator;
  readonly recentMoves: Locator;
  readonly offers: Locator;
  readonly moveForm: Locator;

  constructor(private readonly page: Page) {
    this.newJobButton = page.getByRole('button', { name: 'New job' });
    this.recentMoves = page.getByRole('region', { name: 'Recent moves' });
    this.offers = page.getByRole('region', { name: 'Offers' });
    this.moveForm = page.locator('form.move');
  }

  /** Opens the Dashboard and waits for the jobs to load. */
  async gotoDashboard(): Promise<void> {
    await this.open('/jobs');
    await this.recentMoves.or(this.newJobButton).first().waitFor();
  }

  /** Opens the Applications board and waits for the jobs to load. */
  async gotoApplications(): Promise<void> {
    await this.open('/jobs/applications');
    await this.newJobButton.waitFor();
  }

  /** Opens the Skills page and waits for the jobs to load. */
  async gotoSkills(): Promise<void> {
    await this.open('/jobs/skills');
    await this.page.getByRole('region', { name: 'Skill ranking' }).waitFor();
  }

  /**
   * Opens the Skills page on the jobs seen on the market and waits for them to load; it does not need the
   * account to track any job.
   */
  async gotoMarket(): Promise<void> {
    await this.open('/jobs/skills');
    const loaded = this.page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === '/api/job-postings',
    );
    await this.page.getByRole('button', { name: 'Market', exact: true }).click();
    await loaded;
  }

  /** Fills and saves the New job form, then waits for the form to close. */
  async addJob(job: JobFormInput): Promise<void> {
    await this.newJobButton.click();
    const form = this.page.getByRole('form', { name: 'New job' });
    await form.getByLabel('Job title').fill(job.title);
    await form.getByLabel('Company', { exact: true }).fill(job.company);
    await form.getByLabel('Initial status').selectOption({ label: job.initialStatus });
    await form.getByLabel('Skill', { exact: true }).fill(job.skill);
    await form.getByRole('button', { name: 'Add skill' }).click();
    await form.getByRole('button', { name: 'Save' }).click();
    await form.waitFor({ state: 'detached' });
  }

  /** The board card of the job with this title. */
  card(title: string): Locator {
    return this.page
      .getByRole('article')
      .filter({ has: this.page.getByRole('heading', { level: 3, name: title }) });
  }

  /** The board column with this status label. */
  column(statusLabel: string): Locator {
    return this.page.getByRole('region', { name: statusLabel, exact: true });
  }

  /** Opens the detail panel of a job from its card. */
  async openJob(title: string): Promise<void> {
    await this.card(title).click();
    await this.page.getByRole('region', { name: title, exact: true }).waitFor();
  }

  /** Picks a status in the open panel's "Move to" list and presses Move. */
  async moveTo(statusLabel: string): Promise<void> {
    await this.moveForm.getByLabel('Move to').selectOption({ label: statusLabel });
    await this.moveForm.getByRole('button', { name: 'Move' }).click();
  }

  /** The row of a skill in the Skills ranking. */
  skillRow(name: string): Locator {
    return this.page.getByRole('row').filter({ has: this.page.getByRole('rowheader', { name }) });
  }

  /** Presses the "I have it" toggle of a skill. */
  async toggleOwned(name: string): Promise<void> {
    await this.skillRow(name).getByRole('button').click();
  }

  private async open(path: string): Promise<void> {
    const loaded = this.page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/jobs',
    );
    await this.page.goto(path);
    await loaded;
  }
}
