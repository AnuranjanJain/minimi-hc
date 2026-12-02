const FIELDS = ['vendor', 'plan', 'currency', 'region', 'interval', 'commitment', 'unit'];
const key = (value) => value.trim().toLowerCase().replace(/\s+/g, ' ');
const matchDimensions = (a, b) => FIELDS.every((field) => key(a[field]) === key(b[field]));
const comparable = (a, b) => matchDimensions(a, b)
  && FIELDS.every((field) => key(a[field]) !== 'unknown');

const currencySymbols = { 'US$': 'USD', 'CA$': 'CAD', 'C$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', '€': 'EUR', '£': 'GBP', '₹': 'INR' };
const currencyPattern = '(?:US\\$|CA\\$|C\\$|AU\\$|A\\$|[A-Z]{3}\\b|[$€£₹])';
const amountPattern = '\\d+(?:,\\d{3})*(?:\\.\\d+)?';

function moneyMatches(price) {
  const { quote } = price;
  const before = new RegExp(`(?:^|[^\\w])(${currencyPattern})\\s*(${amountPattern})(?![\\d.,])`, 'g');
  const after = new RegExp(`(?:^|[^\\w])(${amountPattern})\\s+([A-Z]{3})\\b`, 'g');
  const currency = (mark) => currencySymbols[mark] ?? (mark === '$' && /\b(?:USD|US|United States)\b/.test(quote) ? 'USD' : mark);
  const listed = [
    ...Array.from(quote.matchAll(before), (match) => [match, match[1], match[2]]),
    ...Array.from(quote.matchAll(after), (match) => [match, match[2], match[1]]),
  ];
  const interval = key(price.interval);
  const cadence = { month: /(?:\/|\bper\s+|\beach\s+)(?:mo|months?)\b|\bmonthly\b/i,
    year: /(?:\/|\bper\s+|\beach\s+)(?:yr|years?)\b|\b(?:annual(?:ly)?|yearly)\b/i }[interval];
  if (!cadence) return false;
  return listed.some(([match, mark, amount]) => {
    if (currency(mark) !== price.currency.toUpperCase() || Number(amount.replaceAll(',', '')) !== Number(price.amount)) return false;
    const start = match.index + match[0].length;
    const end = listed.filter(([other]) => other.index >= start).reduce((limit, [other]) => Math.min(limit, other.index), quote.length);
    const terms = quote.slice(start, end);
    const priceTerms = terms.replace(/\bbilled\s+(?:annually|monthly|yearly)\b|\b(?:annual|yearly|monthly)\s+(?:billing|commitment)\b/gi, '');
    if (!cadence.test(priceTerms)) return false;
    if (key(price.unit) !== 'plan' && !terms.toLowerCase().includes(key(price.unit))) return false;
    const commitment = key(price.commitment);
    if (commitment === 'monthly') return /\bbilled monthly\b|\bmonthly billing\b|\bmonth.to.month\b/i.test(terms);
    if (commitment === 'annual' || commitment === 'yearly') return /\bbilled annually\b|\bannual billing\b|\byearly billing\b|\bannual commitment\b/i.test(terms);
    return commitment === 'unknown';
  });
}

export function validatePrices(candidates, sources) {
  const byId = new Map(sources.map((source) => [source.id, source]));
  return candidates.filter((price) => {
    const source = byId.get(price.sourceId);
    if (!source || price.quote.trim().length < 5 || !source.excerpt.includes(price.quote)) return false;
    if (FIELDS.some((field) => !price[field]?.trim())) return false;
    if (!/^\d+(?:\.\d{1,4})?$/.test(price.amount)) return false;
    return moneyMatches(price);
  });
}

function label(price) {
  return `${price.currency.toUpperCase()} ${price.amount} per ${price.interval}${key(price.unit) === 'plan' ? '' : ` per ${price.unit}`}`;
}

function conflicting(prices) {
  return prices.some((price, index) => prices.slice(index + 1)
    .some((other) => matchDimensions(price, other) && Number(price.amount) !== Number(other.amount)));
}

export function comparePrices(entities, before, after, coverage) {
  return entities.map((vendor) => {
    const prior = before.filter((price) => key(price.vendor) === key(vendor));
    const current = after.filter((price) => key(price.vendor) === key(vendor));
    const refs = (prices) => [...new Set(prices.map((price) => price.sourceId))];
    if (current.length === 0) {
      return { vendor, status: 'Unverified', detail: coverage.get(vendor)
        ? 'The search did not yield a usable current price.'
        : 'The pricing search could not be completed.', sourceIds: [] };
    }
    if (conflicting(prior) || conflicting(current)) {
      return { vendor, status: 'Unverified', detail: 'Sources disagree on a price for the same plan and terms.',
        sourceIds: refs([...prior, ...current]) };
    }
    const pairs = prior.flatMap((baseline) => current
      .filter((latest) => comparable(baseline, latest))
      .map((latest) => ({ baseline, latest })));
    if (pairs.length === 0) {
      return { vendor, status: 'Unverified',
        detail: `Current evidence lists ${label(current[0])} for ${current[0].plan}. No comparable earlier price was saved.`,
        sourceIds: refs(current) };
    }
    const distinctPairs = pairs.filter(({ baseline }, index) =>
      pairs.findIndex((pair) => matchDimensions(pair.baseline, baseline)) === index);
    const changes = distinctPairs.filter(({ baseline, latest }) => Number(baseline.amount) !== Number(latest.amount));
    return {
      vendor,
      status: changes.length ? 'Price changed' : 'Same observed price',
      detail: distinctPairs.map(({ baseline, latest }) => {
        const price = Number(baseline.amount) === Number(latest.amount)
          ? label(latest) : `${label(baseline)} → ${label(latest)}`;
        return `${latest.plan} (${latest.region}, ${latest.commitment}): ${price}.`;
      }).join(' '),
      sourceIds: refs(distinctPairs.flatMap(({ baseline, latest }) => [baseline, latest])),
    };
  }).map((finding) => ({ ...finding, kind: 'Pricing' }));
}
