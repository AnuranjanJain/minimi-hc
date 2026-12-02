import { localDate } from '../memory/dates.js';

export const DEMO_ENTITIES = ['Alder Postgres', 'Birch Database', 'Cedar Cloud'];
const PLANS = ['Starter', 'Core', 'Basic'];

function demoPrice(index, amount, date, version) {
  const vendor = DEMO_ENTITIES[index];
  const plan = PLANS[index];
  const quote = `${vendor} ${plan} costs USD ${amount} per month per project in the US, billed monthly.`;
  const source = {
    id: `fixture-${index}-${version}`, title: `${vendor} · sample pricing`, url: null,
    excerpt: quote, retrievedAt: date, publishedAt: null, fixture: true,
  };
  const price = { vendor, plan, currency: 'USD', amount, interval: 'month', unit: 'project',
    region: 'US', commitment: 'monthly', quote, sourceId: source.id };
  return { source, price };
}

export function seedDemo(store, profile, now, timeZone) {
  const at = now - 7 * 86_400_000;
  const investigation = store.create(profile, 'Postgres hosting · demo baseline');
  store.append(investigation, 'user', 'Which Postgres hosts should we shortlist for a small team?', at);
  const baseline = [demoPrice(0, '20', at, 'before'), demoPrice(1, '30', at, 'before')];
  const answer = store.append(investigation, 'assistant',
    'For this demo shortlist Alder Postgres (USD 20/month), Birch Database (USD 30/month), and Cedar Cloud. The original research did not establish a comparable Cedar price.',
    at + 1000, { sources: baseline.map(({ source }) => source), prices: baseline.map(({ price }) => price),
      entities: DEMO_ENTITIES, fixture: true });
  const followup = store.create(profile, 'Postgres hosting · follow-up');
  const date = localDate(at, timeZone);
  return { conversation: followup, priorId: answer.id,
    prompt: `On ${date} I asked about Postgres hosting. Has any pricing changed since then?` };
}

export function demoSearch(vendor, now) {
  const index = DEMO_ENTITIES.indexOf(vendor);
  const amounts = ['24', '30', '18'];
  return demoPrice(index, amounts[index], now, 'current');
}
