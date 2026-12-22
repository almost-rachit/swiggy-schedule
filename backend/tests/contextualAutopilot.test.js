import assert from 'node:assert/strict';
import test from 'node:test';
import { scheduleStore } from '../src/db/scheduleStore.js';
import {
  applySkipSuggestion,
  dismissSkipSuggestion,
  getAvailabilityOverviewForUser,
} from '../src/services/availabilityService.js';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

test('Contextual Autopilot: detects 3 previous Friday dinner skips and asks before changing upcoming Friday', async () => {
  const originalListOcc = scheduleStore.listUserOccurrences;
  const originalListSchedules = scheduleStore.listSchedules;
  const originalListPeriods = scheduleStore.listAvailabilityPeriods;
  const originalListHistory = scheduleStore.listOrderHistory;
  const originalListDismissed = scheduleStore.listDismissedSuggestionKeys;
  const originalDismiss = scheduleStore.dismissSuggestionKey;
  const originalUpdateOcc = scheduleStore.updateOccurrence;

  const dismissed = new Set();
  const updated = [];

  // Tuesday 2026-12-22
  const now = new Date('2026-12-22T06:00:00Z');
  const mockOccurrences = [
    { id: 'occ-fri-1', user_id: DEMO_USER_ID, schedule_id: 's1', scheduled_date: '2026-12-04', meal_type: 'dinner', status: 'skipped', total_amount: 140 },
    { id: 'occ-fri-2', user_id: DEMO_USER_ID, schedule_id: 's1', scheduled_date: '2026-12-11', meal_type: 'dinner', status: 'skipped', total_amount: 140 },
    { id: 'occ-fri-3', user_id: DEMO_USER_ID, schedule_id: 's1', scheduled_date: '2026-12-18', meal_type: 'dinner', status: 'skipped', total_amount: 140 },
    { id: 'occ-fri-next', user_id: DEMO_USER_ID, schedule_id: 's1', scheduled_date: '2026-12-25', meal_type: 'dinner', status: 'pending_confirmation', total_amount: 145 },
  ];

  scheduleStore.listUserOccurrences = async () => mockOccurrences;
  scheduleStore.listSchedules = async () => [{ id: 's1', active: true }];
  scheduleStore.listAvailabilityPeriods = async () => [];
  scheduleStore.listOrderHistory = async () => [];
  scheduleStore.listDismissedSuggestionKeys = async () => Array.from(dismissed);
  scheduleStore.dismissSuggestionKey = async (_uid, key) => { dismissed.add(key); };
  scheduleStore.updateOccurrence = async (id, patch) => {
    updated.push({ id, patch });
    const target = mockOccurrences.find((o) => o.id === id);
    if (target) Object.assign(target, patch);
    return target;
  };

  try {
    const overview = await getAvailabilityOverviewForUser(DEMO_USER_ID, { now });

    assert.equal(Array.isArray(overview.contextualCapabilities), true);
    assert.equal(overview.skipPatterns.length, 1);
    assert.equal(overview.skipPatterns[0].dayName, 'Friday');
    assert.equal(overview.skipPatterns[0].mealType, 'dinner');
    assert.equal(overview.skipPatterns[0].skipCount, 3);
    assert.equal(overview.skipPatterns[0].confidence, 'high');

    const patternSug = overview.suggestions.find((s) => s.reason === 'skip_pattern');
    assert.ok(patternSug, 'Expected a skip_pattern suggestion');
    assert.equal(patternSug.requiresConfirmation, true);
    assert.equal(
      patternSug.explanation,
      "You skipped dinner on 3 previous Fridays. Would you like to keep this Friday's dinner order?"
    );

    const holidaySug = overview.suggestions.find((s) => s.reason === 'holiday');
    assert.ok(holidaySug, 'Expected a holiday suggestion for Dec 25');
    assert.equal(holidaySug.requiresConfirmation, true);
    assert.ok(holidaySug.explanation.includes('Christmas'));

    // Dismissing (Keep) removes only that suggestion without modifying the occurrence
    await dismissSkipSuggestion(DEMO_USER_ID, patternSug.suggestionId, { now });
    assert.equal(updated.length, 0);
    const afterDismiss = await getAvailabilityOverviewForUser(DEMO_USER_ID, { now });
    assert.equal(afterDismiss.suggestions.some((s) => s.reason === 'skip_pattern'), false);

    // Applying a suggestion explicitly skips only the targeted occurrence
    const res = await applySkipSuggestion(
      DEMO_USER_ID,
      {
        suggestionId: holidaySug.suggestionId,
        affectedOccurrenceIds: holidaySug.affectedOccurrenceIds,
        reason: holidaySug.reason,
        startDate: holidaySug.startDate,
        endDate: holidaySug.endDate,
      },
      { now }
    );
    assert.equal(res.skippedCount, 1);
    assert.equal(updated.length, 1);
    assert.equal(updated[0].id, 'occ-fri-next');
    assert.equal(updated[0].patch.status, 'skipped');
  } finally {
    scheduleStore.listUserOccurrences = originalListOcc;
    scheduleStore.listSchedules = originalListSchedules;
    scheduleStore.listAvailabilityPeriods = originalListPeriods;
    scheduleStore.listOrderHistory = originalListHistory;
    scheduleStore.listDismissedSuggestionKeys = originalListDismissed;
    scheduleStore.dismissSuggestionKey = originalDismiss;
    scheduleStore.updateOccurrence = originalUpdateOcc;
  }
});
