/**
 * Pure time parsing, formatting, range checking, and option generation utilities for prism-time-picker.
 */

export interface TimeParts {
  hours: number; // 0-23
  minutes: number; // 0-59
  seconds: number; // 0-59
}

export interface TimeOption {
  value: string; // 'HH:mm' or 'HH:mm:ss'
  label: string; // locale-formatted label
  secondsFromMidnight: number;
}

export interface PrismTimePickerStrings {
  chooseTime: string;
  invalidTime: string;
  timeOutOfRange: string;
  noTimes: string;
}

export const TIME_PICKER_STRINGS_EN: PrismTimePickerStrings = {
  chooseTime: 'Choose time',
  invalidTime: 'Invalid time',
  timeOutOfRange: 'Time is out of range',
  noTimes: 'No available times',
};

export const TIME_PICKER_STRINGS_IT: PrismTimePickerStrings = {
  chooseTime: 'Scegli orario',
  invalidTime: 'Orario non valido',
  timeOutOfRange: 'Orario fuori intervallo',
  noTimes: 'Nessun orario disponibile',
};

export function getTimePickerStrings(
  lang: string,
  overrides?: Partial<PrismTimePickerStrings>,
): PrismTimePickerStrings {
  const base = lang.toLowerCase().startsWith('it') ? TIME_PICKER_STRINGS_IT : TIME_PICKER_STRINGS_EN;
  return overrides ? { ...base, ...overrides } : base;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseIsoTime(value: string): TimeParts | null {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = m[3] !== undefined ? Number(m[3]) : 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) return null;
  return { hours, minutes, seconds };
}

export function timePartsToSeconds(parts: TimeParts): number {
  return parts.hours * 3600 + parts.minutes * 60 + parts.seconds;
}

export function formatIsoTime(parts: TimeParts, includeSeconds: boolean): string {
  const base = `${pad2(parts.hours)}:${pad2(parts.minutes)}`;
  return includeSeconds ? `${base}:${pad2(parts.seconds)}` : base;
}

export function secondsToIsoTime(totalSeconds: number, includeSeconds: boolean): string {
  const clamped = ((totalSeconds % 86400) + 86400) % 86400;
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return formatIsoTime({ hours, minutes, seconds }, includeSeconds);
}

/**
 * Parses user-typed 24-hour or 12-hour (AM/PM) time strings into canonical `'HH:mm'` or `'HH:mm:ss'`.
 */
export function parseUserTimeInput(raw: string, includeSeconds: boolean): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/i.exec(trimmed);
  if (!m) return null;

  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const hasExplicitSeconds = m[3] !== undefined;
  const seconds = hasExplicitSeconds ? Number(m[3]) : 0;
  const meridiem = m[4]?.toLowerCase().replace(/\./g, '');

  if (minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) return null;

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'am') hours = hours === 12 ? 0 : hours;
    else if (meridiem === 'pm') hours = hours === 12 ? 12 : hours + 12;
  } else {
    if (hours < 0 || hours > 23) return null;
  }

  return formatIsoTime({ hours, minutes, seconds }, includeSeconds || hasExplicitSeconds);
}

export function isTimeInRange(iso: string, min?: string, max?: string): boolean {
  const p = parseIsoTime(iso);
  if (!p) return false;
  const sec = timePartsToSeconds(p);
  if (min) {
    const minP = parseIsoTime(min);
    if (minP && sec < timePartsToSeconds(minP)) return false;
  }
  if (max) {
    const maxP = parseIsoTime(max);
    if (maxP && sec > timePartsToSeconds(maxP)) return false;
  }
  return true;
}

export function resolveHourCycle(lang: string, prop?: '12' | '24' | ''): '12' | '24' {
  if (prop === '12' || prop === '24') return prop;
  try {
    const resolved = new Intl.DateTimeFormat(lang, { hour: 'numeric' }).resolvedOptions().hourCycle;
    if (resolved === 'h11' || resolved === 'h12') return '12';
  } catch {
    // Fallback to 24h
  }
  return '24';
}

export function formatTimeDisplay(iso: string, lang: string, hourCycle: '12' | '24', includeSeconds: boolean): string {
  const parts = parseIsoTime(iso);
  if (!parts) return iso;
  const dt = new Date(Date.UTC(2024, 0, 1, parts.hours, parts.minutes, parts.seconds));
  try {
    return new Intl.DateTimeFormat(lang, {
      hour: '2-digit',
      minute: '2-digit',
      ...(includeSeconds ? { second: '2-digit' } : {}),
      hourCycle: hourCycle === '12' ? 'h12' : 'h23',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return formatIsoTime(parts, includeSeconds);
  }
}

export function generateTimeOptions(
  stepMinutes: number,
  lang: string,
  hourCycle: '12' | '24',
  min?: string,
  max?: string,
): TimeOption[] {
  const stepSeconds = Math.max(1, Math.round((stepMinutes > 0 ? stepMinutes : 30) * 60));
  const includeSeconds = stepSeconds % 60 !== 0;
  const minP = min ? parseIsoTime(min) : null;
  const maxP = max ? parseIsoTime(max) : null;
  const minSec = minP ? timePartsToSeconds(minP) : 0;
  const maxSec = maxP ? timePartsToSeconds(maxP) : 86399;

  const options: TimeOption[] = [];
  for (let s = 0; s < 86400; s += stepSeconds) {
    if (s < minSec || s > maxSec) continue;
    const value = secondsToIsoTime(s, includeSeconds);
    options.push({
      value,
      label: formatTimeDisplay(value, lang, hourCycle, includeSeconds),
      secondsFromMidnight: s,
    });
  }
  return options;
}
