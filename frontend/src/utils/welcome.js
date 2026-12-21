export const WELCOME_STORAGE_KEY = 'swiggy_autopilot_welcomed';

export function hasSeenWelcome() {
  try {
    return localStorage.getItem(WELCOME_STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_STORAGE_KEY, 'true');
  } catch {
    // Non-fatal if storage is blocked
  }
}
