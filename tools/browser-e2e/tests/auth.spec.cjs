const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

function stagingCredentials() {
  // GitHub Actions generates fresh, private credentials for its disposable
  // Compose stack; never commit secrets or print these values in test output.
  const file = path.resolve(__dirname, '../../../platform/docker-compose/.env');
  const content = fs.readFileSync(file, 'utf8');
  const values = Object.fromEntries(
    content.split(/\r?\n/).filter(s => /^[A-Z][A-Z0-9_]*=/.test(s))
      .map(s => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; })
  );
  if (!values.SUPER_ADMIN_EMAIL || !values.SUPER_ADMIN_PASSWORD) {
    throw new Error('Ephemeral staging admin credentials unavailable');
  }
  return { email: values.SUPER_ADMIN_EMAIL, password: values.SUPER_ADMIN_PASSWORD };
}

test('public Angular application renders sign-in form', async ({ page }) => {
  await page.goto('/public/login');
  await expect(page.getByRole('heading', { name: 'Sign In', exact: true })).toBeVisible();
  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('#password')).toBeVisible();
  await expect(page.locator('#submit')).toBeVisible();
});

test('unauthenticated visitors cannot view protected dashboard', async ({ page }) => {
  await page.goto('/private');
  await expect(page).toHaveURL(/\/public\/login/);
  await expect(page.locator('#submit')).toBeVisible();
});


test('unauthenticated visitors cannot access cluster, policy, scanner or report routes', async ({ page }) => {
  const protectedRoutes = [
    '/private/clusters/1/summary',
    '/private/clusters/1/images',
    '/private/clusters/1/falco',
    '/private/clusters/1/reports',
    '/private/policies',
    '/private/users'
  ];
  for (const route of protectedRoutes) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/public\/login/, { timeout: 15_000 });
    await expect(page.locator('#submit')).toBeVisible();
  }
});

test('real seeded admin signs in through Angular and sees the security dashboard', async ({ page }) => {
  const credentials = stagingCredentials();
  await page.goto('/public/login');
  await expect(page.locator('#email')).toBeVisible();
  await page.locator('#email').fill(credentials.email);
  await page.locator('#password').fill(credentials.password);
  await page.locator('#submit').click();
  await expect(page).toHaveURL(/\/private/, { timeout: 20_000 });
  // On a freshly seeded installation, m9sweeper deliberately opens its
  // first-run Setup Cluster dialog over the authenticated dashboard.
  // Verify the real dashboard mounted and the modal is usable rather than
  // falsely failing on the accessibility-hidden background heading.
  await expect(page.locator('.revamp-dashboard-intro h1'))
    .toHaveText('Cluster security overview', { timeout: 20_000 });
  const onboarding = page.getByRole('dialog');
  if (await onboarding.isVisible()) {
    await expect(onboarding.getByRole('heading', { name: 'Setup Cluster' })).toBeVisible();
    await expect(onboarding.getByRole('button', { name: 'Select Kubeconfig' })).toBeVisible();
  } else {
    await expect(page.getByRole('heading', { name: 'Cluster security overview' })).toBeVisible();
    await expect(page.locator('app-scanner-connectivity')).toBeVisible();
  }
});

test('primary navigation renders destination pages at handset width', async ({ page }) => {
  const credentials = stagingCredentials();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/public/login');
  await page.locator('#email').fill(credentials.email);
  await page.locator('#password').fill(credentials.password);
  await page.locator('#submit').click();
  await expect(page.locator('.revamp-dashboard-intro h1')).toBeVisible();

  const onboarding = page.getByRole('dialog');
  if (await onboarding.isVisible()) await page.keyboard.press('Escape');
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  await nav.getByRole('link', { name: 'Policies' }).click();
  await expect(page.locator('app-policy-list mat-table')).toBeVisible();
  await nav.getByRole('link', { name: 'Exceptions' }).click();
  await expect(page.locator('#listOfExceptions')).toBeVisible();
  await nav.getByRole('link', { name: 'Overview' }).click();
  await expect(page.locator('.revamp-dashboard-intro h1')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
