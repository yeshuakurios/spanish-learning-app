// End-to-end smoke test: sign in, finish a day, reload (session must persist), sign out.
// Needs a running app with a test account, e.g.
//   npx wrangler dev --local --port 8787      (after npm run build and a local migration)
//   E2E_USER=tester E2E_PASSWORD=... npm run e2e
// E2E_PASSWORD is needed only for an account that has a password. Name-only accounts sign in with E2E_USER alone.
// Set PLAYWRIGHT_CHROMIUM_PATH to a Chromium binary if the bundled browser is not installed.
import { chromium, devices } from 'playwright';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8787';
const USER = process.env.E2E_USER;
const PASSWORD = process.env.E2E_PASSWORD;
if (!USER) {
  console.error('Set E2E_USER (and E2E_PASSWORD if the account has one) for an account that has not finished Lesson 1 yet.');
  process.exit(2);
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
const problems = [];
page.on('pageerror', e => problems.push(`page error: ${e.message}`));

try {
  await page.goto(`${BASE}/#/login`, { waitUntil: 'networkidle' });
  await page.fill('#username', USER);
  await page.click('button[type=submit]');
  // Accounts with a password get a password field after the first attempt.
  const password = page.locator('#password');
  if (await password.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false)) {
    if (!PASSWORD) throw new Error('this account needs E2E_PASSWORD');
    await password.fill(PASSWORD);
    await page.click('button[type=submit]');
  }
  await page.waitForSelector('text=Start the lesson', { timeout: 15000 });

  // Ten new words as quick quizzes. Any answer moves on: a right one teaches the word, a wrong one
  // brings it back once, and a second miss sends it to review, so the loop always ends.
  await page.click('text=Start the lesson');
  await page.waitForSelector('.say-line');
  for (let i = 0; i < 40 && await page.locator('.say-line').count(); i++) {
    await page.locator('.choice').first().click();
    await page.click('button:text-is("Continue")');
    await page.waitForTimeout(50);
  }
  await page.locator('.choice').first().click();
  await page.click('button:text-is("Continue")');
  await page.click('button:has-text("I said it out loud")');
  await page.waitForSelector('text=Lesson 1 done');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('text=/Lesson 2 of \\d+/', { timeout: 15000 });

  await page.click('a[href="#/profile"]');
  await page.click('button:has-text("Sign out")');
  await page.waitForSelector('#username', { timeout: 10000 });
  console.log('smoke test passed: sign in, complete lesson 1, persist across reload, sign out');
} catch (err) {
  problems.push(err.message);
} finally {
  await browser.close();
}

if (problems.length) {
  console.error('smoke test failed:\n' + problems.join('\n'));
  process.exit(1);
}
