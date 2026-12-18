/**
 * Configurable Indian national & regional holidays / special dates (YYYY-MM-DD).
 * Used to warn users when recurring meal schedules land on holidays so they can skip in one tap.
 */
export const HOLIDAYS = [
  { date: '2026-12-25', name: 'Christmas Day', type: 'national' },
  { date: '2026-12-31', name: "New Year's Eve", type: 'special' },
  { date: '2027-01-01', name: "New Year's Day", type: 'special' },
  { date: '2027-01-14', name: 'Makar Sankranti / Pongal', type: 'regional' },
  { date: '2027-01-26', name: 'Republic Day', type: 'national' },
  { date: '2027-03-06', name: 'Maha Shivaratri', type: 'regional' },
  { date: '2027-03-22', name: 'Holi', type: 'national' },
  { date: '2027-03-26', name: 'Good Friday', type: 'national' },
  { date: '2027-04-14', name: 'Ambedkar Jayanti / Vishu', type: 'regional' },
  { date: '2027-05-01', name: 'Labour Day', type: 'regional' },
  { date: '2027-08-15', name: 'Independence Day', type: 'national' },
  { date: '2027-08-25', name: 'Janmashtami', type: 'regional' },
  { date: '2027-09-05', name: 'Ganesh Chaturthi', type: 'regional' },
  { date: '2027-10-02', name: 'Gandhi Jayanti', type: 'national' },
  { date: '2027-10-10', name: 'Dussehra', type: 'national' },
  { date: '2027-10-29', name: 'Diwali', type: 'national' },
  { date: '2027-11-15', name: 'Guru Nanak Jayanti', type: 'national' },
  { date: '2027-12-25', name: 'Christmas Day', type: 'national' },
];

const HOLIDAY_MAP = new Map(HOLIDAYS.map((h) => [h.date, h]));

export function getHolidayForDate(dateStr) {
  return HOLIDAY_MAP.get(dateStr) || null;
}
