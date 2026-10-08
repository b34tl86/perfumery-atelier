import { chromium, type FullConfig } from '@playwright/test';

/** Signs in once and saves the session, so every spec starts at the bench. */
export default async function globalSetup(config: FullConfig) {
  const { baseURL, storageState } = config.projects[0].use;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`${baseURL}/login`);
  await page.fill('input[name=email]', process.env.ATELIER_TEST_EMAIL!);
  await page.fill('input[name=password]', process.env.ATELIER_TEST_PASSWORD!);
  await page.click('button[type=submit]');
  await page.waitForURL(`${baseURL}/`);
  await page.context().storageState({ path: storageState as string });
  await browser.close();
}
