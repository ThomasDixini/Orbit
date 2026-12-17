import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { isDemoMode } from '../finances/demo/demo-mode';
import { SessionStore } from './session-store';

/** Where a person lands once signed in: the first module. */
export const APP_HOME_ROUTE = '/routines';

/**
 * Lets only a signed-in person into a module, and sends anyone else to the sign-in screen. The demo shows
 * made-up data from the browser alone, so it needs no account.
 * @example { path: 'routines', canActivate: [authGuard], ... }
 */
export const authGuard: CanActivateFn = () => {
  if (isDemoMode() || inject(SessionStore).token() !== null) return true;
  return inject(Router).createUrlTree(['/login']);
};

/**
 * Keeps a signed-in person off the sign-in screen: "Sign in" on the landing page takes them to the app,
 * as showing the form again reads as having been signed out.
 * @example { path: 'login', canActivate: [signedOutGuard], component: Login }
 */
export const signedOutGuard: CanActivateFn = () => {
  if (inject(SessionStore).token() === null) return true;
  return inject(Router).createUrlTree([APP_HOME_ROUTE]);
};
