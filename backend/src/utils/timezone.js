export const IST_TIMEZONE = 'Asia/Kolkata';

const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function isValidTimezone(tz) {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidTimeString(timeStr) {
  if (typeof timeStr !== 'string') return false;
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return false;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

export function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns YYYY-MM-DD, weekday (0=Sun..6=Sat), hour, minute in the given IANA timezone.
 */
export function getLocalDatePartsInTimezone(date, timeZone = 'Asia/Kolkata') {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = Number(map.year);
  const month = map.month;
  const day = map.day;
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);

  return {
    year,
    month: Number(month),
    day: Number(day),
    dateStr: `${year}-${month}-${day}`,
    weekday: WEEKDAY_MAP[map.weekday],
    hour,
    minute,
  };
}

export function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getWeekdayFromDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Computes the UTC ISO timestamp for `preferredTime` on `dateStr` in `timeZone`,
 * and derives separate notification, confirmation-expiry, and order-processing timestamps:
 * - preferred_delivery_at: target delivery time in `timeZone`
 * - notify_at: 30 minutes before preferred_delivery_at
 * - order_processing_at: 10 minutes before preferred_delivery_at
 * - confirmation_deadline (expires_at): 10 minutes before preferred_delivery_at
 */
export function computeScheduleTimeline(dateStr, preferredTime, timeZone = 'Asia/Kolkata') {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = preferredTime.split(':').map(Number);

  let guessMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  for (let i = 0; i < 2; i++) {
    const actual = getLocalDatePartsInTimezone(new Date(guessMs), timeZone);
    const actualWallMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      0,
      0
    );
    const targetWallMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
    guessMs += targetWallMs - actualWallMs;
  }

  return {
    preferred_delivery_at: new Date(guessMs).toISOString(),
    prepare_at: new Date(guessMs - 60 * 60 * 1000).toISOString(),
    notify_at: new Date(guessMs - 30 * 60 * 1000).toISOString(),
    order_processing_at: new Date(guessMs - 10 * 60 * 1000).toISOString(),
    confirmation_deadline: new Date(guessMs - 10 * 60 * 1000).toISOString(),
  };
}

export function computeConfirmationDeadlineIso(dateStr, preferredTime, timeZone = IST_TIMEZONE) {
  return computeScheduleTimeline(dateStr, preferredTime, timeZone).confirmation_deadline;
}

export function getIstDateParts(date = new Date()) {
  return getLocalDatePartsInTimezone(date, IST_TIMEZONE);
}

export function getTodayIstDateStr(date = new Date()) {
  return getLocalDatePartsInTimezone(date, IST_TIMEZONE).dateStr;
}

export function formatIstTimestamp(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}
