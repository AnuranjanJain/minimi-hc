function dateMatches(quote, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const at = Date.parse(day + 'T00:00:00Z');
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== day) return false;
  const [year, , dayOfMonth] = day.split('-');
  const date = new Date(at);
  const month = date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  const token = `(?:${month}|${month.slice(0, 3)}\\.?)`;
  const number = `0?${Number(dayOfMonth)}(?:st|nd|rd|th)?`;
  const named = new RegExp(`\\b(?:${token}\\s+${number}|${number}\\s+${token})[ ,]+${year}\\b`, 'i');
  return quote.includes(day) || named.test(quote);
}

export function compareReleases(entities, candidates, results, since, today) {
  return entities.map((vendor) => {
    const result = results.find((item) => item.vendor === vendor);
    const sources = new Map((result?.sources ?? []).map((source) => [source.id, source]));
    const eligible = candidates.filter((event) => {
      const source = sources.get(event.sourceId);
      return event.vendor === vendor && source && event.title.trim().length >= 3 && event.quote.trim().length >= 12
        && event.quote.includes(event.title.trim()) && source.excerpt.includes(event.quote) && dateMatches(event.quote, event.date)
        && event.date > since && event.date <= today;
    });
    if (!eligible.length) {
      return {
        vendor, kind: 'Release', status: result?.ok ? 'No release verified' : 'Unverified',
        detail: result?.ok ? 'No relevant release with dated evidence after the baseline was verified in the sources checked.'
          : 'The release search could not be completed.',
        sourceIds: [],
      };
    }
    return {
      vendor, kind: 'Release', status: 'Relevant release',
      detail: [...new Set(eligible.map((event) => `${event.date} · ${event.title.trim()}`))].slice(0, 3).join('\n'),
      sourceIds: [...new Set(eligible.map(({ sourceId }) => sourceId))],
    };
  });
}
