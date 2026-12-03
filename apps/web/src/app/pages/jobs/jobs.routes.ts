import { Routes } from '@angular/router';
import { Applications } from './applications/applications';
import { Dashboard } from './dashboard/dashboard';
import { JobsShell } from './jobs-shell/jobs-shell';
import { Skills } from './skills/skills';

/** Pages of the Job Search module, lazy-loaded under `/jobs`; the module root opens the Dashboard. */
export const JOBS_ROUTES: Routes = [
  {
    path: '',
    component: JobsShell,
    children: [
      { path: '', component: Dashboard, title: 'Dashboard · Job Search' },
      { path: 'applications', component: Applications, title: 'Applications · Job Search' },
      { path: 'skills', component: Skills, title: 'Skills · Job Search' },
    ],
  },
];
