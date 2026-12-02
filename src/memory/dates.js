const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthPattern = MONTHS.map((name) => `${name.slice(0, 3)}(?:${name.slice(3)})?`).join('|');

export function localDate(at, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(at);
}

function dayStart(date, timeZone) {
  const utc = Date.parse(`${date}T00:00:00Z`);
  let low = utc - 86_400_000;
  let high = utc + 86_400_000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (localDate(mid, timeZone) < date) low = mid;
    else high = mid;
  }
  return high;
}

function shift(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function resolveDay(input, at, timeZone) {
  const today = localDate(at, timeZone);
  const normalized = input.toLowerCase();
  const iso = normalized.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const dayFirst = normalized.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})(?:\\s+(\\d{4}))?\\b`));
  const monthFirst = normalized.match(new RegExp(`\\b(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`));
  const weekday = normalized.match(new RegExp(`\\b(?:(last)\\s+)?(${DAYS.join('|')})\\b`));
  let date = iso;
  if (!date && (dayFirst || monthFirst)) {
    const [, first, second, year] = dayFirst ?? monthFirst;
    const day = dayFirst ? first : second;
    const month = MONTHS.findIndex((name) => name.startsWith(dayFirst ? second : first)) + 1;
    const suffix = `-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
    const baseYear = Number(today.slice(0, 4));
    date = `${year ?? baseYear}${suffix}`;
    if (!year && date > today) date = `${baseYear - 1}${suffix}`;
  }
  if (!date && /\byesterday\b/.test(normalized)) date = shift(today, -1);
  if (!date && weekday) {
    const index = new Date(`${today}T00:00:00Z`).getUTCDay();
    const offset = (index - DAYS.indexOf(weekday[2]) + 7) % 7;
    date = shift(today, -(offset || (weekday[1] ? 7 : 0)));
  }
  if (!date && /\b(?:ask(?:ed)?|say|said|tell|told)(?: you)? today\b/.test(normalized)) date = today;
  if (!date) return null;
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) return null;
  return { date, start: dayStart(date, timeZone), end: dayStart(shift(date, 1), timeZone) };
}
