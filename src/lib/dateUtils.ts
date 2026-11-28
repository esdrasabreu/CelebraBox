const pad2 = (n: number): string => String(Math.trunc(n)).padStart(2, '0');

/**
 * Parses an event date string safely into a Date object.
 * Date-only strings (YYYY-MM-DD) are parsed as local midnight rather than UTC midnight.
 */
export function parseEventDate(dateStr?: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    const localDate = new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0);
    return Number.isNaN(localDate.getTime()) ? null : localDate;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats any stored event date string into the local `YYYY-MM-DDTHH:mm` format
 * expected by `<input type="datetime-local">`, preventing UTC slice shifts.
 */
export function formatDateTimeForInput(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const parsed = parseEventDate(trimmed);
  if (!parsed) return '';

  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}T${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

/**
 * Converts a local `YYYY-MM-DDTHH:mm` string from `<input type="datetime-local">`
 * into an ISO 8601 string with the browser's explicit local timezone offset (e.g. -03:00),
 * preserving the exact wall-clock hour selected by the host.
 */
export function toLocalIsoWithOffset(localDateTimeStr: string): string {
  if (!localDateTimeStr || !localDateTimeStr.trim()) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(localDateTimeStr.trim());
  if (!match) {
    const parsed = parseEventDate(localDateTimeStr);
    if (!parsed) return '';
    return toLocalIsoWithOffset(formatDateTimeForInput(parsed.toISOString()));
  }

  const [, y, m, d, hh, mm, ss = '00'] = match;
  const localDate = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss), 0);
  if (Number.isNaN(localDate.getTime())) return '';

  const offsetMinutes = -localDate.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offHours = pad2(Math.floor(absOffset / 60));
  const offMins = pad2(absOffset % 60);

  return `${y}-${m}-${d}T${hh}:${mm}:${ss}${sign}${offHours}:${offMins}`;
}
