import { authGuard, signedOutGuard } from './core/auth/auth-guard';
import { Routes } from '@angular/router';
import { Landing } from './pages/landing/landing';
import { Login } from './pages/login/login';

export const routes: Routes = [
  { path: '', component: Landing, title: 'Orbit' },
  {
    path: 'login',
    canActivate: [signedOutGuard],
    component: Login,
    title: 'Sign in · Orbit',
  },
  {
    path: 'routines',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./pages/routines/routines.routes').then((module) => module.ROUTINES_ROUTES),
  },
  {
    path: 'finances',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./pages/finances/finances.routes').then((module) => module.FINANCES_ROUTES),
  },
  {
    path: 'jobs',
    canActivate: [authGuard],
    loadChildren: () => import('./pages/jobs/jobs.routes').then((module) => module.JOBS_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
