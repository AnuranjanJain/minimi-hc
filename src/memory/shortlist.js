const key = (value) => value.toLowerCase().replace(/\s+/g, ' ').trim();

export function uniqueEntities(values) {
  const entities = new Map();
  for (const value of values) {
    if (typeof value !== 'string' || !value.trim()) continue;
    const name = value.trim().slice(0, 80);
    if (!entities.has(key(name))) entities.set(key(name), name);
  }
  return [...entities.values()].slice(0, 8);
}

export function explicitShortlist(text) {
  if (text.includes('?')) return [];
  const match = text.trim().match(/^(?:(?:let['’]s|we(?: will|['’]ll)?|i(?: will|['’]ll)?)\s+)?(?:final\s+)?(?:shortlist(?:ed)?|our shortlist|the shortlist)\s*(?:(?:these|the following)(?:\s+(?:five|[2-8]))?\s*)?(?:is\s+|[:—-]\s*|\s+)([\s\S]+)$/i);
  if (!match) return [];
  const entries = match[1].trim().replace(/[.!]$/, '').split(/[,;\n]+|\s+and\s+/i)
    .map((item) => item.replace(/^\s*(?:(?:[-*•]|\d+[.)])\s+)?/, '').trim())
    .filter(Boolean);
  if (entries.length < 2 || entries.length > 8) return [];
  if (!entries.every((item) => /^[\p{L}\p{N}][\p{L}\p{N} .’'+&()-]{0,63}$/u.test(item)
    && item.split(/\s+/).length <= 6)) return [];
  return uniqueEntities(entries);
}
