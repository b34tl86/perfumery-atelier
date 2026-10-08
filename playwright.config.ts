import { defineConfig, devices } from '@playwright/test';

// The app is behind sign-in. Run with your account's details, e.g.
// `ATELIER_TEST_EMAIL=... ATELIER_TEST_PASSWORD=... npx playwright test`.
const signedIn = !!process.env.ATELIER_TEST_EMAIL && !!process.env.ATELIER_TEST_PASSWORD;

export default defineConfig({
  testDir: './tests',
  globalSetup: signedIn ? './tests/global-setup.ts' : undefined,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    storageState: signedIn ? 'test-results/.auth.json' : undefined,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
