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

    // Focused Dashboard hierarchy + visible dish photos + summary strip
    await expect(
      page.getByRole('heading', { name: /Good morning|Good afternoon|Good evening|Hey there|Your Meals/i })
    ).toBeVisible();
    await expect(page.getByText(/Remaining Budget|Weekly Spending/i)).toBeVisible();
    await expect(page.getByText(/Meals Lined Up/i)).toBeVisible();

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

    // Restore desktop viewport & verify Autopilot bar lives on /schedules with zero Auto tick logs
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/schedules');
    const autopilotRegion = page.getByRole('region', { name: /Autopilot status/i });
    await expect(autopilotRegion).toBeVisible();
    const detailsBtn = autopilotRegion.getByRole('button', { name: /Details/i });
    await expect(detailsBtn).toHaveAttribute('aria-expanded', 'false');
    await detailsBtn.click();
    await expect(autopilotRegion).not.toContainText(/Auto tick/i);
    await expect(autopilotRegion).not.toContainText(/Prepared \d+/i);
    await detailsBtn.click();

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

    // Save schedule & verify on /schedules
    await page.getByRole('button', { name: /Save Schedule/i }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/schedules');
    await expect(page.getByText(title).first()).toBeVisible();

    // Pause then Resume via header toggle switch
    const pauseSwitch = page.getByRole('switch', { name: `Pause ${title}` });
    await pauseSwitch.click();
    const resumeSwitch = page.getByRole('switch', { name: `Resume ${title}` });
    await expect(resumeSwitch).toBeVisible();
    await resumeSwitch.click();
    await expect(page.getByRole('switch', { name: `Pause ${title}` })).toBeVisible();

    // Open overflow menu -> Delete confirmation modal and dismiss with Escape
    await page.getByRole('button', { name: `More actions for ${title}` }).click();
    await page.getByRole('menuitem', { name: /^Delete$/i }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toBeVisible();
    await expect(deleteDialog).toContainText(title);
    await page.keyboard.press('Escape');
    await expect(deleteDialog).toBeHidden();
    await expect(page.getByText(title).first()).toBeVisible();

    // Re-open and confirm delete
    await page.getByRole('button', { name: `More actions for ${title}` }).click();
    await page.getByRole('menuitem', { name: /^Delete$/i }).click();
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: /Delete Schedule/i }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(page.getByRole('button', { name: `More actions for ${title}` })).toHaveCount(0);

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

    // Trigger autopilot refresh from /schedules to ensure Bell has live notifications
    await page.goto('/schedules');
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

    const protectedMcpRes = await request.get(`${BACKEND_URL}/api/mcp/status`);
    expect(protectedMcpRes.status()).toBe(401);
  });

  test('6. 1-tap college preset, Campus Batch ₹0 delivery, and Swiggy MCP live drawer', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Navigate to Create Schedule and trigger a 1-tap college preset
    await page.goto('/create-schedule');
    await page.getByRole('button', { name: 'Late-Night Study' }).click();
    const batchSwitch = page.getByRole('switch', { name: /Campus Batch Delivery/i });
    await expect(batchSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText(/Campus Batch · ₹0/i)).toBeVisible();

    await page.getByRole('button', { name: /Save Schedule/i }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/schedules');
    await expect(page.getByText(/Late-Night Study Fuel/i).first()).toBeVisible();

    // 2. Navigate to discreet bottom-of-sidebar "Swiggy Impact & MCP" page & verify MCP activity
    const impactLink = page.getByRole('link', { name: /Swiggy Impact & MCP/i }).first();
    await impactLink.click();
    await expect(page).toHaveURL(/\/impact$/);
    await expect(page.getByRole('heading', { name: /Swiggy Impact & MCP/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Live Swiggy MCP activity/i })).toBeVisible();
    await expect(page.getByText('search_menu').first()).toBeVisible();
    await expect(page.getByText(/Safety & Checkout Mode/i)).toBeVisible();

    await page.goto('/schedules');
    await expect(page.getByText(/Late-Night Study Fuel/i).first()).toBeVisible();

    // 3. Clean up created preset schedule via overflow menu so repeated E2E runs stay deterministic
    await page.getByRole('button', { name: 'More actions for Late-Night Study Fuel' }).click();
    await page.getByRole('menuitem', { name: /^Delete$/i }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: /Delete Schedule/i }).click();
    await expect(deleteDialog).toBeHidden();

    guard.assertClean();
  });

  test('7. Smart taste controls, live Picked for You cards, and unavailable dish Try instead fallback', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Open Food Preferences (/ai-config) and test live taste controls + Picked for You
    await page.goto('/ai-config');
    await expect(page.getByRole('heading', { name: /Picked for You/i })).toBeVisible();

    const highProteinBtn = page.getByRole('button', { name: /High Protein/i });
    await highProteinBtn.click();
    await expect(highProteinBtn).toHaveAttribute('aria-pressed', 'true');

    const spicyBtn = page.getByRole('button', { name: /Spicy.*Bold/i });
    await spicyBtn.click();
    await expect(spicyBtn).toHaveAttribute('aria-pressed', 'true');

    // Save preferences, reload, and verify persistence
    await page.getByRole('button', { name: /Save Preferences/i }).click();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('button', { name: /High Protein/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.getByRole('button', { name: /Spicy.*Bold/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Restore Balanced + Medium default
    await page.getByRole('button', { name: /Balanced Everyday fuel/i }).click();
    await page.getByRole('button', { name: /Medium.*Balanced/i }).click();
    await page.getByRole('button', { name: /Save Preferences/i }).click();
    await page.waitForTimeout(300);

    // 2. Open Menu (/fixed-food) -> verify Picked for you chip + Currently unavailable Try instead tray
    await page.goto('/fixed-food');
    await expect(page.getByText(/Palak Paneer Combo/i)).toBeVisible();
    await expect(page.getByText(/Currently unavailable/i).first()).toBeVisible();
    await expect(page.getByText(/Try instead/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Pick this/i }).first()).toBeVisible();

    await page.getByRole('button', { name: /Picked for you/i }).click();
    await expect(page.getByRole('button', { name: /Picked for you/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    guard.assertClean();
  });

  test('8. Frictionless confirmation: deadline pill, Auto-confirm toggle persistence, and 1-tap Confirm all', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Verify Home Dashboard shows prominent Confirm by deadline pill & compact Confirm all shortcut
    await expect(page.getByText(/Confirm by /i).first()).toBeVisible();

    // 2. Toggle Auto-confirm on /schedules and verify it persists across reload
    await page.goto('/schedules');
    const firstAutoSwitch = page.getByRole('switch', { name: /Auto-confirm for /i }).first();
    await expect(firstAutoSwitch).toBeVisible();
    await expect(firstAutoSwitch).toHaveAttribute('aria-checked', 'false');
    await firstAutoSwitch.click();
    await expect(firstAutoSwitch).toHaveAttribute('aria-checked', 'true');
    await page.reload();
    await expect(page.getByRole('switch', { name: /Auto-confirm for /i }).first()).toHaveAttribute(
      'aria-checked',
      'true'
    );
    // Toggle back off cleanly
    await page.getByRole('switch', { name: /Auto-confirm for /i }).first().click();
    await expect(page.getByRole('switch', { name: /Auto-confirm for /i }).first()).toHaveAttribute(
      'aria-checked',
      'false'
    );

    // 3. One-tap Confirm all on /confirmations moves queued meals to Coming up & /history
    await page.goto('/confirmations');
    const confirmAllBtn = page.getByRole('button', { name: /Confirm all \(\d+\)/i });
    await expect(confirmAllBtn).toBeVisible();
    await confirmAllBtn.click();
    await expect(page.getByText(/All caught up/i)).toBeVisible();

    await page.getByRole('tab', { name: /Coming up/i }).click();
    await expect(page.getByText(/Confirmed/i).first()).toBeVisible();

    guard.assertClean();
  });

  test('9. Calendar Day & Week views, combinable meal/status filters, and direct Reschedule persistence', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    await page.goto('/calendar');
    await expect(page.getByRole('heading', { name: /^Calendar$/i })).toBeVisible();

    // 1. Toggle cleanly between Week and Day views
    const dayTab = page.getByRole('tab', { name: /^Day$/i });
    const weekTab = page.getByRole('tab', { name: /^Week$/i });
    await expect(weekTab).toHaveAttribute('aria-selected', 'true');
    await dayTab.click();
    await expect(dayTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/^Lunch$/i).first()).toBeVisible();
    await weekTab.click();
    await expect(weekTab).toHaveAttribute('aria-selected', 'true');

    // 2. Test combinable filters + Reset
    await page.getByRole('button', { name: /^Lunch$/i }).click();
    await expect(page.getByRole('button', { name: /^Lunch$/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByRole('button', { name: /^Skipped$/i }).click();
    await expect(page.getByRole('button', { name: /^Reset$/i })).toBeVisible();
    await page.getByRole('button', { name: /^Show all meals$/i }).click();

    // 3. Direct in-calendar Reschedule moves meal & persists after reload
    const rescheduleBtn = page.getByRole('button', { name: /^Reschedule$/i }).first();
    await expect(rescheduleBtn).toBeVisible();
    await rescheduleBtn.click();

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('heading', { name: /Reschedule meal/i })).toBeVisible();

    // Move to a safe afternoon lunch time (14:30) on the same date to avoid conflicts
    await modal.getByLabel(/Custom delivery time/i).fill('14:30');
    await modal.getByRole('button', { name: /Save new time/i }).click();
    await expect(modal).toBeHidden();

    await expect(page.getByText(/Moved/i).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText(/2:30 PM/i).first()).toBeVisible();

    guard.assertClean();
  });

  test('10. Mobile (375x812): 4-tab bottom nav, Profile page, Notification bottom sheet & zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Verify exact 4-tab bottom nav
    const bottomNav = page.getByRole('navigation', { name: /Mobile navigation/i });
    await expect(bottomNav).toBeVisible();
    for (const label of ['Home', 'Schedule', 'Orders', 'Profile']) {
      await expect(bottomNav.getByRole('link', { name: new RegExp(`^${label}`) })).toBeVisible();
    }

    // 2. Navigate across core routes & assert 0 horizontal overflow on every route
    for (const route of ['/', '/schedules', '/calendar', '/confirmations', '/history', '/profile', '/welcome']) {
      await page.goto(route);
      const overflowOk = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflowOk, `Mobile route ${route} should have 0 horizontal overflow`).toBe(true);
    }

    // 3. Verify Profile page Dark Mode toggle & settings links
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /^Profile$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Demo Student/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Food Preferences/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Notification Settings/i })).toBeVisible();

    // 4. Open Bell notification bottom sheet on mobile & close cleanly
    const bellBtn = page.getByRole('button', { name: /^Notifications/i }).first();
    await bellBtn.click();
    const sheet = page.getByRole('dialog', { name: /Notification center/i });
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    guard.assertClean();
  });

  test('11. Intelligent Budget Management: period switch, ₹3,000 split persistence, over-budget alert & Home strip', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Verify upgraded Remaining Budget strip on Home (/)
    await expect(page.getByText(/Remaining Budget/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Adjust budget/i })).toBeVisible();
    await page.getByRole('link', { name: /Adjust budget/i }).click();
    await expect(page).toHaveURL(/\/budget$/);
    await expect(page.getByRole('heading', { name: /^Food Budget$/i })).toBeVisible();

    // 2. Verify 4-slot distribution & switch Daily/Weekly/Monthly
    for (const slot of ['Breakfast', 'Lunch', 'Snacks', 'Dinner']) {
      await expect(page.getByText(slot, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: /Fits Your Remaining Budget/i })).toBeVisible();

    // 3. Lower budget to ₹200 weekly to trigger over-budget warning & persist across reload
    await page.getByRole('tab', { name: /^weekly$/i }).click();
    await page.getByLabel(/Budget limit in rupees/i).fill('200');
    await page.getByRole('button', { name: /Save budget/i }).click();
    await expect(page.getByText(/over plan/i).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('tab', { name: /^weekly$/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel(/Budget limit in rupees/i)).toHaveValue('200');

    // 4. Restore ₹3,000 monthly default
    await page.getByRole('tab', { name: /^monthly$/i }).click();
    await page.getByLabel(/Budget limit in rupees/i).fill('3000');
    await page.getByRole('button', { name: /Smart auto-split/i }).click();
    await page.getByRole('button', { name: /Save budget/i }).click();
    await expect(page.getByText(/of ₹3,000/i)).toBeVisible();

    guard.assertClean();
  });

  test('12. Group Meals: Room 304 split, customize roommate dish, confirm & mobile 375px check', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Navigate to /groups via sidebar link
    await page.getByRole('link', { name: /Group meals/i }).click();
    await expect(page).toHaveURL(/\/groups$/);
    await expect(page.getByRole('heading', { name: /^Group Meals$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Room 304/i })).toBeVisible();
    await expect(page.getByText(/Hostel Bowl Co\./i).first()).toBeVisible();
    await expect(page.getByText(/Bill split/i)).toBeVisible();

    // Verify all dish photos loaded cleanly
    const imgsLoaded = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    });
    expect(imgsLoaded).toBe(true);

    // 2. Customize Kabir's dish & spice preference -> persists on reload
    const customizeBtns = page.getByRole('button', { name: /^Customize$/i });
    await customizeBtns.nth(1).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Chole Masala Rice Bowl/i }).click();
    await modal.getByRole('button', { name: 'Spicy', exact: true }).click();
    await modal.getByRole('button', { name: /Save choice/i }).click();
    await expect(modal).toBeHidden();
    await page.reload();
    await expect(page.getByText(/Chole Masala Rice Bowl/i).first()).toBeVisible();

    // 3. Confirm group order
    await page.getByRole('button', { name: /Confirm group order/i }).click();
    await expect(page.getByText(/Group order confirmed/i).first()).toBeVisible();

    // 4. Mobile 375x812 check -> 0 horizontal overflow & Groups link visible in Schedule sub-nav
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileOverflowOk = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(mobileOverflowOk).toBe(true);
    await expect(page.getByRole('link', { name: /^Groups$/i })).toBeVisible();

    guard.assertClean();
  });

  test('13. Food Wastage Prevention: Mark away, auto-pause, Resume early, History waste stat & MCP demand tool', async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await loginAsDemoStudent(page);

    // 1. Open /calendar and mark away via AvailabilityModal
    await page.goto('/calendar');
    await page.getByRole('button', { name: /Mark away/i }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Next 3 days/i }).click();
    await modal.getByRole('button', { name: /Save & pause/i }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByText(/Travelling/i).first()).toBeVisible();

    // 2. Check /schedules shows paused window & Resume early cleans it up
    await page.goto('/schedules');
    await expect(page.getByText(/Paused /i).first()).toBeVisible();
    await page.getByRole('button', { name: /Resume early/i }).first().click();

    // 3. Check /history displays Waste prevented stat tile
    await page.goto('/history');
    await expect(page.getByText(/Waste prevented/i)).toBeVisible();

    // 4. Check /under-the-hood shows report_demand_adjustment MCP tool
    await page.goto('/under-the-hood');
    await expect(page.getByText(/report_demand_adjustment/i).first()).toBeVisible();

    guard.assertClean();
  });
});
