import { defineConfig } from '@playwright/test';

/** Loads the built extension in a real browser, over a stand-in for LinkedIn and for Orbit. */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  forbidOnly: Boolean(process.env['CI']),
  // No retries: a test that only passes on a second try is a bug to see, not to hide.
  retries: 0,
  timeout: 90_000,
  // A step that cannot be done fails here, long before the time a whole run may take.
  use: { actionTimeout: 10_000 },
  reporter: process.env['CI'] ? 'github' : 'list',
});
