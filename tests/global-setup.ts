import { chromium, type FullConfig } from '@playwright/test';
import { totpCode } from '../src/lib/totp';

/** Signs in once and saves the session, so every spec starts at the bench. */
export default async function globalSetup(config: FullConfig) {
  const { baseURL, storageState } = config.projects[0].use;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`${baseURL}/login`);
  await page.fill('input[name=email]', process.env.ATELIER_TEST_EMAIL!);
  await page.fill('input[name=password]', process.env.ATELIER_TEST_PASSWORD!);
  await page.click('button[type=submit]');
  await page.waitForURL('**/login/verify');
  await page.fill('input[name=code]', totpCode(process.env.ATELIER_TEST_TOTP_SECRET!, Math.floor(Date.now() / 30_000)));
  await page.click('button[type=submit]');
  await page.waitForURL(`${baseURL}/`);
  await page.context().storageState({ path: storageState as string });
  await browser.close();
}
