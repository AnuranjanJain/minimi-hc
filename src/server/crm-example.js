import { localDate } from '../memory/dates.js';
import { explicitShortlist } from '../memory/shortlist.js';

export const CRM_SHORTLIST = ['Alder CRM', 'Birch CRM', 'Cedar CRM', 'Dogwood CRM', 'Elm CRM'];
export const CRM_CANDIDATES = [...CRM_SHORTLIST, 'Fir CRM', 'Grove CRM', 'Hazel CRM', 'Ivy CRM', 'Juniper CRM'];
const DAY = 86_400_000;

function pricing(vendor, amount, at, phase) {
  const quote = `${vendor} Team supports 20 seats and costs USD ${amount} per seat each month in the US with monthly billing.`;
  const sourceId = `crm-${vendor.split(' ')[0].toLowerCase()}-${phase}`;
  return {
    source: { id: sourceId, url: null, title: `${vendor} · sample pricing`, excerpt: quote, retrievedAt: at, fixture: true },
    fact: { vendor, plan: 'Team', currency: 'USD', region: 'US', interval: 'month',
      commitment: 'monthly', unit: 'seat', amount, sourceId, quote },
  };
}

export function seedCrm(store, profile, now, timeZone) {
  const at = now - 7 * DAY;
  const id = store.create(profile, 'CRM shortlist · demo baseline');
  store.append(id, 'user', 'Compare ten CRM tools for a 20-person sales team.', at);
  const facts = [pricing(CRM_SHORTLIST[0], '20', at, 'before'), pricing(CRM_SHORTLIST[2], '30', at, 'before')];
  const baseline = store.append(id, 'assistant', `The ten CRM options are ${CRM_CANDIDATES.join(', ')}.`, at + 1000, {
    entities: CRM_CANDIDATES, prices: facts.map(({ fact }) => fact), sources: facts.map(({ source }) => source),
    fixture: true, scenario: 'crm',
  });
  const selection = `Final shortlist: ${CRM_SHORTLIST.join(', ')}.`;
  store.append(id, 'user', selection, at + 2000, { shortlist: explicitShortlist(selection), fixture: true });
  const conversation = store.create(profile, 'CRM shortlist · follow-up');
  return { conversation, priorId: baseline.id,
    prompt: `On ${localDate(at, timeZone)} we shortlisted 5 CRM tools for a 20-person sales team. Has any of them changed pricing or shipped something big since?` };
}

export function crmExampleProvider(now, timeZone) {
  const quotes = new Map([
    ['Birch CRM', { title: 'team assignment rules', date: localDate(now - 2 * DAY, timeZone) }],
    ['Cedar CRM', { title: 'a new reporting panel', date: localDate(now - 9 * DAY, timeZone) }],
  ]);
  const current = new Map(CRM_SHORTLIST.map((vendor, index) =>
    [vendor, pricing(vendor, ['24', '27', '30', '22', '18'][index], now, 'now')]));
  const events = new Map([...quotes].map(([vendor, value]) => {
    const quote = `On ${value.date}, ${vendor} released ${value.title}.`;
    const sourceId = `crm-${vendor.split(' ')[0].toLowerCase()}-release`;
    return [vendor, { event: { vendor, ...value, quote, sourceId },
      source: { id: sourceId, url: null, title: `${vendor} · sample release notes`, excerpt: quote, retrievedAt: now, fixture: true } }];
  }));
  return {
    async search(query) {
      const vendor = CRM_SHORTLIST.find((name) => query.startsWith(name + ' '));
      if (query.endsWith('release notes')) {
        if (vendor === 'Dogwood CRM') throw new Error('Fixture release search unavailable.');
        return events.has(vendor) ? [events.get(vendor).source] : [];
      }
      return current.has(vendor) ? [current.get(vendor).source] : [];
    },
    async ask(task) {
      if (task === 'prices') return { prices: [...current.values()].map(({ fact }) => fact) };
      if (task === 'releases') return { events: [...events.values()].map(({ event }) => event) };
      throw new Error('Unexpected fixture model task.');
    },
  };
}
