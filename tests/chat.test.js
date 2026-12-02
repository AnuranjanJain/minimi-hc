import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import test from 'node:test';
import { resolveDay } from '../src/memory/dates.js';
import { comparePrices, validatePrices } from '../src/evidence/pricing.js';
import { compareReleases } from '../src/evidence/releases.js';
import { createApp } from '../src/server/index.js';
import { CRM_CANDIDATES, CRM_SHORTLIST, crmExampleProvider } from '../src/server/crm-example.js';

const now = Date.parse('2026-12-01T08:00:00Z');
const zone = 'Asia/Kolkata';
const offline = { canPlan: false, canSearch: false };

async function start(database, providers = offline, clock = () => now) {
  const app = createApp({ database, providers, clock });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  const { port } = app.address();
  return {
    async request(path, input, cookie) {
      const response = await fetch(`http://127.0.0.1:${port}/api/${path}`, {
        method: input ? 'POST' : 'GET',
        headers: { ...(input ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
        ...(input ? { body: JSON.stringify(input) } : {}),
      });
      return { status: response.status, data: await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0] };
    },
    close: () => new Promise((done) => app.close(done)),
  };
}

test('Postgres example uses the same saved baseline after restart and isolates profiles', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'minimi-test-'));
  const db = join(folder, 'chat.sqlite');
  let app = await start(db);
  try {
    const { data: demo, cookie } = await app.request('demo', { timeZone: zone });
    await app.close();
    app = await start(db);
    const result = await app.request('chat', { conversation: demo.conversation, text: demo.prompt,
      timeZone: zone, demoPriorId: demo.priorId }, cookie);
    assert.equal(result.status, 200);
    assert.equal(result.data.reply.payload.recall[0].id, demo.priorId);
    assert.deepEqual(result.data.reply.payload.findings.map((finding) => finding.status),
      ['Price changed', 'Same observed price', 'Unverified']);
    const original = result.data.reply.payload.recall[0].conversation;
    assert.equal((await app.request(`conversations/${original}`)).status, 404);
    const recall = await app.request('chat', { text: 'What did I ask on 24 November?', timeZone: zone }, cookie);
    assert.equal(recall.data.reply.payload.recall[0].text,
      'Which Postgres hosts should we shortlist for a small team?');
  } finally {
    await app.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('local dates handle time zone boundaries without mistaking freshness for recall', () => {
  const spring = resolveDay('on 8 March 2026', now, 'America/New_York');
  assert.equal(spring.end - spring.start, 23 * 60 * 60 * 1000);
  const india = resolveDay('on 3 November', now, zone);
  assert.equal(new Date(india.start).toISOString(), '2026-11-02T18:30:00.000Z');
  assert.equal(resolveDay('is your answer still correct today?', now, zone), null);
});

test('pricing rejects absent evidence and treats different or unknown billing terms as unverified', () => {
  const baseline = { vendor: 'Alder', plan: 'Core', currency: 'USD', amount: '20', region: 'US',
    interval: 'month', unit: 'seat', commitment: 'monthly', quote: 'USD 20 per seat', sourceId: 'source' };
  assert.equal(validatePrices([baseline], [{ id: 'source', excerpt: 'USD 25 per seat' }]).length, 0);
  const cases = ['annual', 'unknown'].map((commitment) => ({ ...baseline, amount: '24', commitment }));
  for (const current of cases) {
    assert.equal(comparePrices(['Alder'], [baseline], [current], new Map([['Alder', true]]))[0].status, 'Unverified');
  }
});

test('price evidence distinguishes a seat count from money and anchors billing terms', () => {
  const quote = 'Team supports 20 seats and costs USD 49 per seat per month, billed annually.';
  const fact = { vendor: 'Alder', plan: 'Team', currency: 'USD', region: 'US', interval: 'month',
    commitment: 'annual', unit: 'seat', amount: '49', quote, sourceId: 's' };
  const sources = [{ id: 's', excerpt: quote }];
  assert.deepEqual(validatePrices([fact, { ...fact, amount: '20' }, { ...fact, currency: 'EUR' },
    { ...fact, commitment: 'monthly' }, { ...fact, interval: 'year' }], sources), [fact]);
});

test('an article publication date cannot stand in for the dated release event', () => {
  const quote = 'On 2026-11-20, Alder released bulk assignment.';
  const events = [{ vendor: 'Alder', title: 'bulk assignment', date: '2026-11-27', quote, sourceId: 's' }];
  const results = [{ vendor: 'Alder', ok: true, sources: [{ id: 's', excerpt: quote, publishedAt: '2026-11-27' }] }];
  assert.equal(compareReleases(['Alder'], events, results, '2026-11-24', '2026-12-01')[0].status, 'No release verified');
});

test('the live turn pipeline recalls a prior answer by topic and checks both source snapshots', async () => {
  let priorId;
  const checked = [];
  const quote = (amount) => `Alder Core costs USD ${amount} per seat each month in the US with monthly billing.`;
  const prices = (amount, sourceId) => [{ vendor: 'Alder', plan: 'Core', currency: 'USD', amount, region: 'US',
    interval: 'month', unit: 'seat', commitment: 'monthly', quote: quote(amount), sourceId }];
  const providers = {
    canPlan: true, canSearch: true,
    async ask(task, input) {
      if (task === 'plan') {
        if (input.requiresRecheck) assert(input.history.some(({ id }) => id === priorId));
        return { route: input.requiresRecheck ? 'recheck' : 'research', priorId,
          entities: ['Alder'], focus: 'pricing', query: 'Alder Postgres hosting pricing' };
      }
      if (task === 'research') {
        return { text: 'The price is USD 20 [s1].', citationIds: ['s1'], entities: ['Alder'], prices: prices('20', 's1') };
      }
      assert.equal(task, 'prices');
      return { prices: prices('24', 's2') };
    },
    async search(query) {
      checked.push(query);
      return [{ id: `s${checked.length}`, url: 'https://example.com/pricing', title: 'Alder pricing',
        excerpt: quote(checked.length === 1 ? '20' : '24'), retrievedAt: now }];
    },
  };
  const app = await start(':memory:', providers);
  try {
    const original = await app.request('chat', { timeZone: zone, text: 'What is Alder Postgres hosting pricing?' });
    priorId = original.data.reply.id;
    const result = await app.request('chat', { timeZone: zone, text: 'Has Alder pricing changed since then?' }, original.cookie);
    assert.equal(result.data.reply.payload.findings[0].status, 'Price changed');
    assert.deepEqual(result.data.reply.payload.findings[0].sourceIds, ['s1', 's2']);
    assert.equal(checked.length, 2);
  } finally {
    await app.close();
  }
});

test('a dated CRM recheck keeps the final five despite model drift and reports partial failure', async () => {
  const fixture = crmExampleProvider(now, zone);
  const calls = [];
  let at = now - 7 * 86_400_000;
  let firstAnswer;
  const providers = {
    canPlan: true, canSearch: true,
    async ask(task, input) {
      if (task !== 'plan') {
        if (task === 'chat') return 'I saved your choices.';
        return fixture.ask(task, input);
      }
      if (input.requiresRecheck) {
        assert(input.history.some(({ shortlist }) => shortlist?.length === 5));
        return { route: 'recheck', priorId: firstAnswer, shortlistId: '', entities: CRM_CANDIDATES,
          focus: 'both', query: 'CRM tools' };
      }
      return { route: 'chat' };
    },
    async search(query, options) {
      calls.push({ query, options });
      return fixture.search(query);
    },
  };
  const app = await start(':memory:', providers, () => at);
  try {
    const initial = await app.request('chat', { text: 'Compare ten CRM tools for our sales team.', timeZone: zone });
    firstAnswer = initial.data.reply.id;
    at += 1200;
    const list = 'Final shortlist: ' + CRM_SHORTLIST.join(', ') + '.';
    const selection = await app.request('chat', { conversation: initial.data.conversation, text: list, timeZone: zone }, initial.cookie);
    at = now;
    const reply = await app.request('chat', {
      text: 'On 24 November we shortlisted 5 CRM tools for a 20-person sales team. Has any of them changed pricing or shipped something big since?',
      timeZone: zone,
    }, initial.cookie);
    const payload = reply.data.reply.payload;
    assert.deepEqual(payload.entities, CRM_SHORTLIST);
    assert(payload.recall.some(({ id }) => id === selection.data.message.id));
    assert.equal(calls.length, 10);
    assert(calls.every(({ query }) => CRM_SHORTLIST.some((name) => query.startsWith(name + ' '))));
    assert(calls.filter(({ query }) => query.endsWith('release notes')).every(({ options }) => options.since === '2026-11-24'));
    const release = (vendor) => payload.findings.find((item) => item.vendor === vendor && item.kind === 'Release');
    assert.equal(release('Birch CRM').status, 'Relevant release');
    assert.equal(release('Cedar CRM').status, 'No release verified');
    assert.equal(release('Dogwood CRM').status, 'Unverified');
  } finally { await app.close(); }
});

test('the keyless CRM browser route links the shortlist and both price snapshots', async () => {
  const app = await start(':memory:');
  try {
    const { data: demo, cookie } = await app.request('demo', { scenario: 'crm', timeZone: zone });
    const result = await app.request('chat', { conversation: demo.conversation, text: demo.prompt,
      timeZone: zone, demoPriorId: demo.priorId }, cookie);
    const payload = result.data.reply.payload;
    assert.equal(payload.fixture, true);
    assert.deepEqual(payload.entities, CRM_SHORTLIST);
    assert.equal(payload.recall[0].role, 'user');
    const prices = payload.findings.filter(({ kind }) => kind === 'Pricing');
    assert.deepEqual(prices.map(({ status }) => status),
      ['Price changed', 'Unverified', 'Same observed price', 'Unverified', 'Unverified']);
    assert.deepEqual(prices[0].sourceIds, ['crm-alder-before', 'crm-alder-now']);
  } finally { await app.close(); }
});
