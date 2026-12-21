import { test, expect } from '@playwright/test';

const BACKEND_URL = 'http://127.0.0.1:4100';

/**
 * Attaches listeners to capture console errors and failed authenticated 4xx/5xx requests.
 */
function attachErrorGuards(page) {
  const consoleErrors = [];
  const failedResponses = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(`pageerror: ${err.message}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (!url.includes('/api/')) return;
    if (res.status() >= 400) {
      // Ignore only deliberate unauthenticated /auth checks if any
      failedResponses.push(`${res.status()} ${res.request().method()} ${url}`);
    }
  });

  return {
    consoleErrors,
    failedResponses,
    assertClean() {
      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(failedResponses, `Failed API calls: ${failedResponses.join(' | ')}`).toEqual([]);
    },
  };
}

async function loginAsDemoStudent(page) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Continue as Demo Student/i }).click();
  await expect(
    page.getByRole('heading', { name: /Good morning|Good afternoon|Good evening|Hey there|Your Meals/i })
  ).toBeVisible();
}

test.describe.serial('Swiggy Autopilot Production E2E Suite', () => {
  test('0. First-time Welcome page gate, interactive preview card, and returning-user Home default', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // First visit lands on standalone Welcome page
    await expect(page.getByRole('heading', { name: /Never forget lunch again/i })).toBeVisible();
    const preview = page.getByLabel('Interactive meal preview');
    const firstDish = await preview.locator('h2').innerText();
    await preview.getByRole('button', { name: /^Swap$/i }).click();
    await expect(preview.locator('h2')).not.toHaveText(firstDish);
    await preview.getByRole('button', { name: /^Confirm$/i }).click();
    await expect(preview.getByText(/daily confirmation feels/i)).toBeVisible();

    // Check every image on Welcome page loaded visibly
    await expect
      .poll(async () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll('img')).every(
            (img) =>
              img.complete &&
              img.naturalWidth > 0 &&
              getComputedStyle(img).opacity === '1'
          )
        )
      )
      .toBe(true);

    // Click primary CTA -> sets flag -> login -> Home (/)
    await page.getByRole('button', { name: /Start planning meals/i }).click();
    const flag = await page.evaluate(() => localStorage.getItem('swiggy_autopilot_welcomed'));
    expect(flag).toBe('true');
    await page.getByRole('button', { name: /Continue as Demo Student/i }).click();
    await expect(
      page.getByRole('heading', { name: /Good morning|Good afternoon|Good evening|Hey there|Your Meals/i })
    ).toBeVisible();

    // Reloading '/' goes straight to Home (skips Welcome)
    await page.reload();
    await expect(
      page.getByRole('heading', { name: /Good morning|Good afternoon|Good evening|Hey there|Your Meals/i })
    ).toBeVisible();

    guard.assertClean();
  });

  test('1. Auth, shell, clean autopilot bar (no Auto tick), visible images, skip link, and responsive overflow', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    await loginAsDemoStudent(page);

    // Keyboard Skip to main content link (must run before clicking controls)
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /Skip to main content/i });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toHaveAttribute('href', '#main-content');

    // Core Dashboard hierarchy + zero Auto tick logs + zero broken/hidden dish photos
    await expect(
      page.getByRole('heading', { name: /Good morning|Good afternoon|Good evening|Hey there|Your Meals/i })
    ).toBeVisible();
    const autopilotRegion = page.getByRole('region', { name: /Autopilot status/i });
    await expect(autopilotRegion).toBeVisible();
    const detailsBtn = autopilotRegion.getByRole('button', { name: /Details/i });
    await expect(detailsBtn).toHaveAttribute('aria-expanded', 'false');
    await detailsBtn.click();
    await expect(autopilotRegion).not.toContainText(/Auto tick/i);
    await expect(autopilotRegion).not.toContainText(/Prepared \d+/i);
    await detailsBtn.click();

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img'));
          return (
            imgs.length > 0 &&
            imgs.every(
              (img) =>
                img.complete &&
                img.naturalWidth > 0 &&
                getComputedStyle(img).opacity === '1'
            )
          );
        })
      )
      .toBe(true);

    // Desktop overflow check (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(desktopOverflow, 'Desktop should have 0 horizontal overflow').toBe(true);

    // Mobile overflow check (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(mobileOverflow, 'Mobile (375px) should have 0 horizontal overflow').toBe(true);

    // Restore desktop viewport
    await page.setViewportSize({ width: 1440, height: 900 });

    guard.assertClean();
  });

  test('2. Schedule lifecycle: create with payment method, pause/resume, Escape modal, delete', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    await page.goto('/create-schedule');
    await expect(page.getByPlaceholder(/Weekday Office Lunch/i)).toBeVisible();

    const title = 'E2E Weeknight Dinner';
    await page.getByPlaceholder(/Weekday Office Lunch/i).fill(title);

    // Switch meal type to Dinner so there is no conflict with seeded 13:00 lunches
    await page.getByRole('button', { name: /Dinner/i }).first().click();

    // Select AI Food Mode so dish selection doesn't depend on restaurant order
    await page.getByRole('button', { name: /AI Food Mode/i }).click();

    // Ensure Cash on Delivery payment method can be selected
    const codBtn = page.getByRole('button', { name: /Cash on Delivery/i });
    await codBtn.click();
    await expect(codBtn).toHaveAttribute('aria-pressed', 'true');

    // Set non-conflicting delivery time
    const timeInput = page.locator('input[type="time"]').first();
    await timeInput.fill('20:00');

    // Save schedule
    await page.getByRole('button', { name: /Save Schedule/i }).click();
    await expect(page).toHaveURL(/\/$/);

    // Confirm schedule appears on Dashboard
    await expect(page.getByText(title).first()).toBeVisible();

    // Pause then Resume
    const scheduleCard = page
      .locator('article, div')
      .filter({ has: page.getByRole('button', { name: `Delete ${title}` }) })
      .last();

    await scheduleCard.getByRole('button', { name: 'Pause' }).click();
    await expect(scheduleCard.getByRole('button', { name: 'Resume' })).toBeVisible();
    await scheduleCard.getByRole('button', { name: 'Resume' }).click();
    await expect(scheduleCard.getByRole('button', { name: 'Pause' })).toBeVisible();

    // Open Delete confirmation modal and dismiss with Escape
    await page.getByRole('button', { name: `Delete ${title}` }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toBeVisible();
    await expect(deleteDialog).toContainText(title);
    await page.keyboard.press('Escape');
    await expect(deleteDialog).toBeHidden();
    await expect(page.getByText(title).first()).toBeVisible();

    // Re-open and confirm delete
    await page.getByRole('button', { name: `Delete ${title}` }).click();
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: /Delete Schedule/i }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(page.getByRole('button', { name: `Delete ${title}` })).toHaveCount(0);

    guard.assertClean();
  });

  test('3. Order confirmations: Swap Meal, confirm occurrence, verify in Order History', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    await page.goto('/confirmations');
    await expect(page.getByRole('heading', { name: /Order Confirmations/i })).toBeVisible();

    // Open visual Swap dish modal and trigger Surprise me AI pick
    const swapBtn = page.getByRole('button', { name: /Swap dish/i }).first();
    await expect(swapBtn).toBeVisible();
    const mealCard = swapBtn.locator('xpath=ancestor::article[1]');
    const beforeHeading = await mealCard.locator('h3').first().innerText();

    await swapBtn.click();
    const swapDialog = page.getByRole('dialog', { name: /Swap your meal/i });
    await expect(swapDialog).toBeVisible();
    await swapDialog.getByRole('button', { name: /Surprise me/i }).click();
    await expect(swapDialog).toBeHidden();
    await expect
      .poll(async () => mealCard.locator('h3').first().innerText(), { timeout: 10_000 })
      .not.toBe(beforeHeading);
    const swappedDishName = (await mealCard.locator('h3').first().innerText()).trim();

    // Confirm the meal
    await mealCard.getByRole('button', { name: /Confirm meal/i }).click();
    await expect(page.getByText(/locked in|Confirmed/i).first()).toBeVisible();

    // Verify confirmed order appears on /history
    await page.goto('/history');
    await expect(page.getByRole('heading', { name: /Order History/i })).toBeVisible();
    await expect(page.getByText(swappedDishName).first()).toBeVisible();

    guard.assertClean();
  });

  test('4. AI preferences, notification preferences persistence, and Bell popover Escape focus return', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // AI Config persistence
    await page.goto('/ai-config');
    await expect(page.getByRole('heading', { name: /Food Preferences/i })).toBeVisible();
    const dislikeInput = page.getByLabel(/Add disliked food item/i);
    await dislikeInput.fill('E2E_Broccoli');
    await page.getByRole('button', { name: /^Add$/i }).click();
    await expect(page.getByText('E2E_Broccoli')).toBeVisible();

    await page.getByRole('button', { name: /Save Preferences/i }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();

    await page.reload();
    await expect(page.getByText('E2E_Broccoli')).toBeVisible();

    // Clean up dislike chip so Demo UI stays tidy
    await page.getByRole('button', { name: /Remove E2E_Broccoli/i }).click();
    await page.getByRole('button', { name: /Save Preferences/i }).click();

    // Notification Preferences persistence
    await page.goto('/notifications/preferences');
    await expect(page.getByRole('heading', { name: /Notification Preferences/i })).toBeVisible();
    const btn60m = page.getByRole('button', { name: /60m/i });
    await btn60m.click();
    await expect(btn60m).toHaveAttribute('aria-pressed', 'true');

    const quietCheckbox = page.getByLabel(/Enable quiet hours/i);
    const wasQuiet = await quietCheckbox.isChecked();
    await quietCheckbox.setChecked(!wasQuiet);

    await page.getByRole('button', { name: /Save Preferences/i }).click();
    await expect(page.getByText(/Notification preferences saved/i)).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: /60m/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.getByLabel(/Enable quiet hours/i)).toBeChecked({ checked: !wasQuiet });

    // Trigger autopilot refresh from Dashboard to ensure Bell has live notifications
    await page.goto('/');
    const autopilotRefreshBtn = page
      .getByRole('region', { name: /Autopilot status/i })
      .getByRole('button', { name: /^Refresh$/i });
    await autopilotRefreshBtn.click();
    await expect(autopilotRefreshBtn).toBeVisible();

    // Open Bell Notification Center, exercise mark-read/dismiss if present, Escape closes & returns focus
    const bellButton = page.getByRole('button', { name: /^Notifications/i }).first();
    await bellButton.click();
    const dialog = page.getByRole('dialog', { name: /Notification center/i });
    await expect(dialog).toBeVisible();

    const markReadBtn = dialog.getByRole('button', { name: /^Mark .* as read$/i }).first();
    if ((await markReadBtn.count()) > 0) {
      await markReadBtn.click();
    }
    const dismissBtn = dialog.getByRole('button', { name: /^Dismiss /i }).first();
    if ((await dismissBtn.count()) > 0) {
      await dismissBtn.click();
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(bellButton).toBeFocused();

    guard.assertClean();
  });

  test('5. Production health, security headers, no path leaks, and standardized 401 contract', async ({
    request,
  }) => {
    const health = await request.get(`${BACKEND_URL}/api/health`);
    expect(health.status()).toBe(200);
    const healthHeaders = health.headers();
    expect(healthHeaders['x-content-type-options']).toBe('nosniff');
    expect(healthHeaders['x-frame-options']).toBe('DENY');
    expect(healthHeaders['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(healthHeaders['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
    expect(healthHeaders['cross-origin-resource-policy']).toBe('same-site');
    expect(healthHeaders['x-powered-by']).toBeUndefined();
    expect(healthHeaders['x-request-id']).toBeTruthy();

    const healthJson = await health.json();
    expect(healthJson.status).toBe('ok');

    const ready = await request.get(`${BACKEND_URL}/api/health/ready`);
    expect(ready.status()).toBe(200);
    const readyText = await ready.text();
    expect(readyText).not.toContain('demo-db.json');
    expect(readyText).not.toContain('/Users/');
    expect(readyText).not.toContain('GEMINI_API_KEY');
    expect(readyText).not.toContain('SERVICE_ROLE');

    const protectedRes = await request.get(`${BACKEND_URL}/api/schedules`);
    expect(protectedRes.status()).toBe(401);
    const errBody = await protectedRes.json();
    expect(errBody.code || errBody.error?.code).toBe('UNAUTHORIZED');
    expect(errBody.requestId).toBeTruthy();
  });
});
