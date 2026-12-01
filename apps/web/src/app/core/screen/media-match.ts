import { DestroyRef, Signal, inject, signal } from '@angular/core';

/**
 * Whether a CSS media query holds, following changes such as turning a phone. False where the browser
 * cannot say. Call it from an injection context.
 * @example private readonly isPhone = mediaMatch('(max-width: 599px)');
 */
export function mediaMatch(query: string): Signal<boolean> {
  const list = globalThis.matchMedia?.(query);
  const matches = signal(list?.matches ?? false);
  const update = (event: { readonly matches: boolean }): void => matches.set(event.matches);
  list?.addEventListener?.('change', update);
  inject(DestroyRef).onDestroy(() => list?.removeEventListener?.('change', update));
  return matches.asReadonly();
}
