export const IST_TZ = 'Asia/Kolkata';

const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getTodayIstDateStr(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = {};
  for (const p of formatter.formatToParts(now)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatIstTime(iso, timeZone = IST_TZ) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timeZone || IST_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  }
}

export function formatIstDateTime(iso, timeZone = IST_TZ) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timeZone || IST_TZ,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TZ,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  }
}

export function getConfirmationTimeRemaining(deadlineIso, now = new Date()) {
  if (!deadlineIso) return null;
  const deadlineMs = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadlineMs)) return null;
  const diffMs = deadlineMs - now.getTime();
  if (diffMs <= 0) return { expired: true, label: 'Expired' };
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return { expired: false, label: `${totalMinutes}m left` };
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return {
    expired: false,
    label: mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`,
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

export function getSundayOfWeek(dateStr) {
  const weekday = getWeekdayFromDateStr(dateStr);
  return addDaysToDateStr(dateStr, -weekday);
}

export function getDayNumber(dateStr) {
  return Number(dateStr.split('-')[2]);
}

export function formatWeekRangeLabel(weekDates) {
  if (!weekDates || weekDates.length === 0) return '';
  const first = weekDates[0];
  const last = weekDates[weekDates.length - 1];
  const [y1, m1] = first.split('-').map(Number);
  const [y2, m2] = last.split('-').map(Number);

  const fmtMonth = (y, m) =>
    new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1))
    );
  const fmtShort = (y, m) =>
    new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1))
    );

  if (y1 === y2 && m1 === m2) {
    return `${fmtMonth(y1, m1)} ${y1}`;
  }
  if (y1 === y2) {
    return `${fmtShort(y1, m1)} to ${fmtShort(y2, m2)} ${y1}`;
  }
  return `${fmtShort(y1, m1)} ${y1} to ${fmtShort(y2, m2)} ${y2}`;
}

export function formatReadableDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatShortIstDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return `${d} ${month} ${y}`;
}

export function getYearMonthFromDateStr(dateStr) {
  const [year, month] = dateStr.split('-').map(Number);
  return { year, month };
}

export function addMonthsToYearMonth(year, month, delta) {
  const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
  };
}

export function formatMonthYearLabel(year, month) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function toDateStrUTC(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generates a complete Sunday to Saturday calendar grid for (year, month).
 * Includes leading/trailing days from adjacent months marked with isCurrentMonth=false.
 */
export function getMonthCalendarCells(year, month) {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const startWeekday = firstOfMonth.getUTCDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - startWeekday;
    const dt = new Date(Date.UTC(year, month - 1, 1 + dayOffset));
    const dateStr = toDateStrUTC(dt);
    cells.push({
      dateStr,
      dayNumber: dt.getUTCDate(),
      weekday: dt.getUTCDay(),
      isCurrentMonth: dt.getUTCFullYear() === year && dt.getUTCMonth() + 1 === month,
    });
  }
  return cells;
}

export function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(timeStr);
  const hour24 = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(hour24) || hour24 < 0 || hour24 > 23) return String(timeStr);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

export function formatFriendlyDate(dateStr, now = new Date()) {
  if (!dateStr) return '';
  const todayStr = getTodayIstDateStr(now);
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const yesterdayStr = addDaysToDateStr(todayStr, -1);

  if (dateStr === todayStr) return 'Today';
  if (dateStr === tomorrowStr) return 'Tomorrow';
  if (dateStr === yesterdayStr) return 'Yesterday';

  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return String(dateStr);
  const [y, m, d] = parts;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatFriendlyMealTime(dateStr, timeStr, now = new Date()) {
  const datePart = dateStr ? formatFriendlyDate(dateStr, now) : '';
  const timePart = timeStr ? formatTime12h(timeStr) : '';
  if (datePart && timePart) return `${datePart} · ${timePart}`;
  return datePart || timePart || '';
}

export function formatFriendlyOrderTimestamp(iso, now = new Date()) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  const dateStr = getTodayIstDateStr(dt);
  const datePart = formatFriendlyDate(dateStr, now);
  const timePart = formatIstTime(iso).toUpperCase().replace(/\s+/g, ' ').trim();
  return `${datePart} · ${timePart}`;
}

export function getIstHour(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TZ,
    hour: 'numeric',
    hour12: false,
  });
  const raw = Number(formatter.format(now));
  return Number.isFinite(raw) ? raw % 24 : 12;
}

export function getIstGreeting(now = new Date()) {
  const hour = getIstHour(now);
  if (hour >= 5 && hour < 12) {
    return {
      greeting: 'Good morning',
      subtitle: 'Lunch is lined up and waiting for your okay.',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      greeting: 'Good afternoon',
      subtitle: "Here's what's cooking for today and next up.",
    };
  }
  if (hour >= 17 && hour < 22) {
    return {
      greeting: 'Good evening',
      subtitle: "Dinner's sorted whenever you're ready.",
    };
  }
  return {
    greeting: 'Hey there',
    subtitle: "Tomorrow's meals are ready whenever you are.",
  };
}

export { WEEKDAY_MAP };
