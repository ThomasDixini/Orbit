import { AppModule, accentRgbVariable, accentVariable, isModuleAvailable } from './app-module';
import { APP_MODULES } from './module-catalog';

describe('isModuleAvailable', () => {
  it('is true when the module has a route', () => {
    const finances: AppModule = { ...APP_MODULES[1], route: '/finances' };

    expect(isModuleAvailable(finances)).toBe(true);
  });

  it('is false for a coming-soon module', () => {
    const upcoming: AppModule = { ...APP_MODULES[3], route: undefined };

    expect(isModuleAvailable(upcoming)).toBe(false);
  });
});

describe('accentRgbVariable', () => {
  it('points at the RGB token of the accent', () => {
    expect(accentRgbVariable('violet')).toBe('var(--color-violet-rgb)');
  });
});

describe('accentVariable', () => {
  it('points at the color token of the accent', () => {
    expect(accentVariable('violet')).toBe('var(--color-violet)');
  });
});

describe('APP_MODULES', () => {
  it('lists Job Search as the third module, opening at /jobs', () => {
    expect(APP_MODULES[2]).toMatchObject({ kind: 'jobs', name: 'Job Search', route: '/jobs' });
  });

  it('keeps one coming-soon slot, the last', () => {
    expect(APP_MODULES.filter((module) => module.kind === 'upcoming')).toEqual([APP_MODULES[3]]);
  });

  it('starts with the routines module, the first one built', () => {
    expect(APP_MODULES[0].kind).toBe('routines');
  });
});
