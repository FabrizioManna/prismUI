/**
 * Pure ISO date (yyyy-mm-dd / yyyy-mm) utilities and localized strings for prism-calendar and prism-date-picker.
 * All calendar arithmetic uses UTC dates to avoid local timezone and DST off-by-one bugs.
 */

export interface IsoDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface YearMonthParts {
  year: number;
  month: number; // 1-12
}

export interface CalendarCell {
  iso: string;
  year: number;
  month: number;
  day: number;
  outside: boolean;
}

export interface PrismCalendarStrings {
  calendar: string;
  previousMonth: string;
  nextMonth: string;
  today: string;
  chooseDate: string;
  invalidDate: string;
  dateOutOfRange: string;
  dateUnavailable: string;
}

export const CALENDAR_STRINGS_EN: PrismCalendarStrings = {
  calendar: 'Calendar',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  today: 'Today',
  chooseDate: 'Choose date',
  invalidDate: 'Invalid date',
  dateOutOfRange: 'Date is out of range',
  dateUnavailable: 'Date is unavailable',
};

export const CALENDAR_STRINGS_IT: PrismCalendarStrings = {
  calendar: 'Calendario',
  previousMonth: 'Mese precedente',
  nextMonth: 'Mese successivo',
  today: 'Oggi',
  chooseDate: 'Scegli data',
  invalidDate: 'Data non valida',
  dateOutOfRange: 'Data fuori intervallo',
  dateUnavailable: 'Data non disponibile',
};

export function getCalendarStrings(lang: string, overrides?: Partial<PrismCalendarStrings>): PrismCalendarStrings {
  const base = lang.toLowerCase().startsWith('it') ? CALENDAR_STRINGS_IT : CALENDAR_STRINGS_EN;
  return overrides ? { ...base, ...overrides } : base;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR_MONTH_RE = /^(\d{4})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

export function formatYearMonth(year: number, month: number): string {
  return `${pad4(year)}-${pad2(month)}`;
}

export function parseIsoDate(value: string): IsoDateParts | null {
  const m = ISO_DATE_RE.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() + 1 !== month || dt.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function parseYearMonth(value: string): YearMonthParts | null {
  const m = YEAR_MONTH_RE.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function todayIso(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(iso: string, delta: number): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + delta));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonthsToDate(iso: string, deltaMonths: number): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  const total = parts.year * 12 + (parts.month - 1) + deltaMonths;
  const year = Math.floor(total / 12);
  const month = (((total % 12) + 12) % 12) + 1;
  const day = Math.min(parts.day, daysInMonth(year, month));
  return formatIsoDate(year, month, day);
}

export function addMonthsToYearMonth(ym: string, deltaMonths: number): string {
  const parts = parseYearMonth(ym);
  if (!parts) return ym;
  const total = parts.year * 12 + (parts.month - 1) + deltaMonths;
  const year = Math.floor(total / 12);
  const month = (((total % 12) + 12) % 12) + 1;
  return formatYearMonth(year, month);
}

export function dayOfWeekUtc(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/**
 * Returns first day of week (0 = Sunday .. 6 = Saturday) for a BCP 47 locale tag.
 * Uses Intl.Locale weekInfo when available, with a fallback table for common locales.
 */
export function getLocaleFirstDayOfWeek(lang: string): number {
  try {
    const locale = new Intl.Locale(lang) as Intl.Locale & {
      getWeekInfo?: () => { firstDay?: number };
      weekInfo?: { firstDay?: number };
    };
    const info = typeof locale.getWeekInfo === 'function' ? locale.getWeekInfo() : locale.weekInfo;
    if (info && typeof info.firstDay === 'number') {
      // Intl weekInfo uses 1=Mon..7=Sun; convert to 0=Sun..6=Sat
      return info.firstDay % 7;
    }
  } catch {
    // Fallback below
  }
  const lc = lang.toLowerCase();
  const parts = lc.split('-');
  const language = parts[0] ?? 'en';
  const region = parts[1]?.toUpperCase();
  if (region && ['US', 'CA', 'JP', 'BR', 'IL', 'MX', 'PH', 'TW', 'ZA'].includes(region)) return 0;
  if (region && ['GB', 'IT', 'DE', 'FR', 'ES', 'PT', 'NL', 'BE', 'AT', 'CH', 'IE', 'AU', 'NZ'].includes(region)) {
    return 1;
  }
  if (
    [
      'it',
      'de',
      'fr',
      'es',
      'pt',
      'nl',
      'pl',
      'sv',
      'no',
      'da',
      'fi',
      'ru',
      'uk',
      'el',
      'tr',
      'cs',
      'ro',
      'hu',
    ].includes(language)
  ) {
    return 1;
  }
  return 0;
}

/**
 * Builds the 2D array of weeks for the given `yyyy-mm` and `firstDayOfWeek` (0=Sun..6=Sat).
 */
export function buildMonthGrid(year: number, month: number, firstDayOfWeek: number): CalendarCell[][] {
  const firstDow = dayOfWeekUtc(year, month, 1);
  const offset = (firstDow - firstDayOfWeek + 7) % 7;
  const totalDays = daysInMonth(year, month);
  const totalCells = Math.ceil((offset + totalDays) / 7) * 7;
  const startDt = new Date(Date.UTC(year, month - 1, 1 - offset));

  const weeks: CalendarCell[][] = [];
  for (let i = 0; i < totalCells; i += 7) {
    const week: CalendarCell[] = [];
    for (let j = 0; j < 7; j++) {
      const dt = new Date(Date.UTC(startDt.getUTCFullYear(), startDt.getUTCMonth(), startDt.getUTCDate() + i + j));
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth() + 1;
      const d = dt.getUTCDate();
      week.push({
        iso: formatIsoDate(y, m, d),
        year: y,
        month: m,
        day: d,
        outside: y !== year || m !== month,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

export function formatMonthHeading(year: number, month: number, lang: string): string {
  const dt = new Date(Date.UTC(year, month - 1, 15));
  try {
    return new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dt);
  } catch {
    return `${formatYearMonth(year, month)}`;
  }
}

export function formatWeekdayHeaders(lang: string, firstDayOfWeek: number): Array<{ short: string; long: string }> {
  // 2024-01-07 is a known Sunday in UTC
  const shortFmt = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' });
  const longFmt = new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' });
  const result: Array<{ short: string; long: string }> = [];
  for (let i = 0; i < 7; i++) {
    const dow = (firstDayOfWeek + i) % 7;
    const dt = new Date(Date.UTC(2024, 0, 7 + dow));
    result.push({ short: shortFmt.format(dt), long: longFmt.format(dt) });
  }
  return result;
}

export function formatFullDateLabel(iso: string, lang: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  try {
    return new Intl.DateTimeFormat(lang, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return iso;
  }
}

export function isDateInRange(iso: string, min?: string, max?: string): boolean {
  if (min && isValidIsoDate(min) && iso < min) return false;
  if (max && isValidIsoDate(max) && iso > max) return false;
  return true;
}
