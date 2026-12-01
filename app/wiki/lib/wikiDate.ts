/** API timestamps without an offset follow the database driver's UTC convention. */
export function wikiDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const normalized =
    typeof value === 'string' &&
    /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(value) &&
    !/(?:Z|[+-]\d\d(?::?\d\d)?)$/i.test(value)
      ? value.replace(' ', 'T') + 'Z'
      : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatWikiDate(value?: string | Date | null): string {
  const date = wikiDate(value);
  if (!date) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}.${part('month')}.${part('day')} ${part('hour')}:${part('minute')}`;
}
