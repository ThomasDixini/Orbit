import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { fakeSession } from '../../core/auth/fake-auth-gateway';
import { SessionStore } from '../../core/auth/session-store';
import { provideFakeBackupGateway } from '../../core/backups/fake-backup-gateway';
import { provideFakeAccessTokensGateway } from '../../core/access-tokens/fake-access-tokens-gateway';
import { provideFakeJobPostingsGateway } from '../../core/jobs/fake-job-postings-gateway';
import { FakeJobsGateway } from '../../core/jobs/fake-jobs-gateway';
import { JobsGateway } from '../../core/jobs/jobs-gateway';
import { FakeNotesGateway } from '../../core/routines/fake-notes-gateway';
import { NotesGateway } from '../../core/routines/notes-gateway';
import { JOBS_ROUTES } from './jobs.routes';

async function openPage(url: string): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideFakeBackupGateway(),
      provideFakeAccessTokensGateway(),
      { provide: JobsGateway, useValue: new FakeJobsGateway() },
      provideFakeJobPostingsGateway(),
      { provide: NotesGateway, useValue: new FakeNotesGateway() },
    ],
  });
  TestBed.inject(SessionStore).start(fakeSession(), false);
  const harness = await RouterTestingHarness.create(url);
  harness.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

function text(element: HTMLElement, selector: string): string | undefined {
  return element.querySelector(selector)?.textContent?.trim();
}

describe('Job Search routes', () => {
  it.each([
    ['/jobs', 'Your search in numbers', 'Dashboard'],
    ['/jobs/applications', 'Applications', 'Applications'],
    ['/jobs/skills', 'What the market is asking for', 'Skills'],
  ])('opens %s with its tab selected', async (url, heading, label) => {
    const element = await openPage(url);

    expect(text(element, 'h1')).toBe(heading);
    expect(text(element, '.tab[aria-current="page"]')).toBe(label);
  });

  it('shows the module dock on every page', async () => {
    const element = await openPage('/jobs/skills');

    expect(element.querySelector('app-module-dock')).not.toBeNull();
  });

  it('titles each page after the module', () => {
    const titles = JOBS_ROUTES[0].children?.map((route) => route.title);

    expect(titles).toEqual([
      'Dashboard · Job Search',
      'Applications · Job Search',
      'Skills · Job Search',
    ]);
  });

  it('keeps the module behind the sign-in guard', () => {
    const jobs = routes.find((route) => route.path === 'jobs');

    expect(jobs?.canActivate).toHaveLength(1);
  });
});
