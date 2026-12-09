/**
 * Playwright E2E Smoke Test (run with `npx playwright test` after starting dev server)
 */
import { test, expect } from '@playwright/test';

test('Agentic Studio boots, renders Home & Active Session, and reports zero console errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('http://localhost:3000');
  await expect(page.getByRole('heading', { name: 'How do you want to start?' })).toBeVisible();

  // Navigate to Active Session and inspect starter sandbox preview
  await page.getByRole('button', { name: 'Active Session' }).click();
  await expect(page.getByText('Agent Stream')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Simulate Bug' })).toBeVisible();

  expect(errors).toEqual([]);
});
