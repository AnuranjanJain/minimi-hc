import { localDate, resolveDay } from '../memory/dates.js';
import { uniqueEntities } from '../memory/shortlist.js';
import { compareReleases } from '../evidence/releases.js';
import { comparePrices, validatePrices } from '../evidence/pricing.js';
import { demoSearch } from './demo.js';
import { crmExampleProvider } from './crm-example.js';

const exactRecall = /\bwhat (?:did|have) i (?:ask|asked|say|said|tell|told)\b/i;
const checkCurrent = /\b(still (?:correct|accurate|true|valid)|since then|what changed|changed since|any (?:pricing changes|changes)|(?:still|has|have).{0,70}chang(?:e|ed))\b/i;
const priceRequest = /\b(pric(?:e|es|ing)|costs?)\b/i;
const releaseRequest = /\b(ship(?:ped)?|releases?|launch(?:ed|es)?|features?)\b/i;

const view = ({ id, conversation, role, text, at }) => ({ id, conversation, role, text, at });

function sourcesForAnswer(answer, sources) {
  const ids = new Set(answer.citationIds);
  return sources.filter(({ id }) => ids.has(id));
}

function candidateTurns(store, profile, message, day, recent) {
  if (day) return store.day(profile, day.start, day.end, message.id);
  const hits = store.search(profile, message.text, message.id);
  const threads = [...new Set(hits.map((hit) => hit.conversation))].slice(0, 3);
  const neighbors = threads.flatMap((id) => {
    const thread = store.messages(id, 100);
    const relevant = new Set(hits.filter((hit) => hit.conversation === id).map((hit) => hit.id));
    return thread.filter((_, index) =>
      thread.slice(Math.max(0, index - 1), index + 2).some((entry) => relevant.has(entry.id)));
  });
  return [...new Map([...recent, ...hits, ...neighbors].map((entry) => [entry.id, entry])).values()].slice(0, 36);
}

async function runSearches(providers, tasks) {
  const results = [];
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const index = next++;
      const { vendor, query, since, kind } = tasks[index];
      try {
        results[index] = { vendor, kind, ok: true, sources: await providers.search(query, { since }) };
      } catch {
        results[index] = { vendor, kind, ok: false, sources: [] };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, tasks.length) }, worker));
  return results;
}

function sourceBundle(results) {
  return [...new Map(results.flatMap(({ sources }) => sources)
    .map((source) => [source.url + source.excerpt, source])).values()];
}

function reportPricing(entities, prior, current, coverage, sources) {
  const findings = comparePrices(entities, validatePrices(prior.payload?.prices ?? [], prior.payload?.sources ?? []),
    current, coverage);
  const referenced = new Set(findings.flatMap(({ sourceIds }) => sourceIds));
  const evidence = [...(prior?.payload?.sources ?? []), ...sources].filter(({ id }) => referenced.has(id));
  return {
    text: 'Here’s what I could verify against the earlier answer.',
    payload: { recall: [view(prior)], findings, sources: evidence, entities, prices: current },
  };
}

async function extract(providers, task, input, property) {
  try {
    return { values: (await providers.ask(task, input))[property], ok: true };
  } catch (error) {
    console.error(`${task} extraction failed: ${error.message}`);
    return { values: [], ok: false };
  }
}

function chooseShortlist(candidates, prior, plan, text) {
  const selections = candidates.filter((entry) => entry.role === 'user' && entry.payload?.shortlist?.length);
  const inThread = selections.filter((entry) => entry.conversation === prior?.conversation);
  const selected = selections.find((entry) => entry.id === plan.shortlistId);
  if (inThread.length && (!selected || selected.conversation === prior.conversation)) {
    return inThread.sort((a, b) => b.at - a.at)[0];
  }
  if (/\bshortlist(?:ed)?\b/i.test(text)) return selected ?? (selections.length === 1 ? selections[0] : null);
  return selected;
}

export async function checkEntities({ providers, entities, baseline, recall, since, today, request, pricing, releases }) {
  const tasks = entities.flatMap((vendor) => [
    ...(pricing ? [{ vendor, kind: 'Pricing', query: `${vendor} official pricing plans` }] : []),
    ...(releases ? [{ vendor, kind: 'Release', since, query: `${vendor} official changelog release notes` }] : []),
  ]);
  const collected = await runSearches(providers, tasks);
  const priceResults = collected.filter(({ kind }) => kind === 'Pricing');
  const releaseResults = collected.filter(({ kind }) => kind === 'Release');
  const priceSources = sourceBundle(priceResults);
  const releaseSources = sourceBundle(releaseResults);
  const [prices, events] = await Promise.all([
    priceSources.length ? extract(providers, 'prices', { entities, sources: priceSources }, 'prices') : { values: [], ok: true },
    releaseSources.length ? extract(providers, 'releases', { request, since, today, checks: releaseResults }, 'events') : { values: [], ok: true },
  ]);
  const current = validatePrices(prices.values, priceSources);
  const earlier = validatePrices(baseline?.payload?.prices ?? [], baseline?.payload?.sources ?? []);
  const coverage = new Map(priceResults.map(({ vendor, ok }) => [vendor, ok]));
  const priceFindings = pricing ? comparePrices(entities, earlier, current, coverage) : [];
  const releaseFindings = releases ? compareReleases(entities, events.values, releaseResults, since, today) : [];
  const findings = entities.flatMap((vendor) => [...priceFindings, ...releaseFindings].filter((finding) => finding.vendor === vendor));
  for (const finding of findings) {
    if ((finding.kind === 'Pricing' && !prices.ok && coverage.get(finding.vendor))
      || (finding.kind === 'Release' && !events.ok && releaseResults.some(({ vendor, ok }) => vendor === finding.vendor && ok))) {
      finding.status = 'Unverified';
      finding.detail = 'Sources were retrieved, but their evidence could not be processed.';
    }
  }
  const cited = new Set(findings.flatMap(({ sourceIds }) => sourceIds));
  const sources = [...new Map([...(baseline?.payload?.sources ?? []), ...priceSources, ...releaseSources]
    .filter(({ id }) => cited.has(id)).map((source) => [source.id, source])).values()];
  return {
    text: `I checked ${entities.length} ${entities.length === 1 ? 'product' : 'products'} against the earlier conversation, starting from ${since}.`,
    payload: { recall: recall.filter(Boolean).map(view), findings, sources, entities, prices: current },
  };
}

export async function answerTurn({ store, providers, profile, message, timeZone, demoPriorId }) {
  const { text, at, id, conversation } = message;
  const day = resolveDay(text, at, timeZone);
  const recent = store.messages(conversation, 12).filter((entry) => entry.id !== id);
  const isRecall = exactRecall.test(text);
  const isRecheck = checkCurrent.test(text);

  if (isRecall && day && !isRecheck) {
    const questions = store.day(profile, day.start, day.end, id).filter(({ role }) => role === 'user');
    return {
      text: questions.length ? `Here’s what you asked on ${day.date}.` : `I couldn’t find a question from ${day.date} in your saved chats.`,
      payload: { recall: questions.map(view) },
    };
  }

  if (message.payload?.shortlist?.length) {
    return { text: `Saved your shortlist of ${message.payload.shortlist.length}: ${message.payload.shortlist.join(', ')}.` };
  }

  if (demoPriorId) {
    const prior = store.get(profile, demoPriorId);
    if (!prior || prior.payload?.fixture !== true || !isRecheck) throw new Error('Run the example using its saved follow-up.');
    if (prior.payload.scenario === 'crm') {
      const candidates = candidateTurns(store, profile, message, day, recent);
      const shortlist = chooseShortlist(candidates, prior, {}, text);
      if (!shortlist || shortlist.conversation !== prior.conversation) throw new Error('The example shortlist was not recovered.');
      const answer = await checkEntities({ providers: crmExampleProvider(at, timeZone), entities: shortlist.payload.shortlist,
        baseline: prior, recall: [shortlist, prior], since: day?.date ?? localDate(shortlist.at, timeZone),
        today: localDate(at, timeZone), request: text, pricing: true, releases: true });
      answer.payload.fixture = true;
      return answer;
    }
    const entities = prior.payload.entities;
    const results = entities.map((vendor) => demoSearch(vendor, at));
    const sources = results.map(({ source }) => source);
    const current = validatePrices(results.map(({ price }) => price), sources);
    const coverage = new Map(entities.map((vendor) => [vendor, true]));
    const answer = reportPricing(entities, prior, current, coverage, sources);
    answer.text = 'I recovered the earlier Postgres shortlist and checked all three sample vendors.';
    answer.payload.fixture = true;
    return answer;
  }

  if (!providers.canPlan) {
    return { text: 'Add OPENAI_API_KEY to .env to enable live chat. You can try the Postgres example or look up a dated question without keys.' };
  }

  const candidates = isRecheck || isRecall ? candidateTurns(store, profile, message, day, recent) : recent;
  const plan = await providers.ask('plan', {
    request: text, date: day?.date, requiresRecheck: isRecheck,
    history: candidates.slice(0, 36).map((entry) => ({
      ...view(entry), text: entry.text.slice(0, 2300), entities: entry.payload?.entities, shortlist: entry.payload?.shortlist,
    })),
  });
  if (plan.route === 'clarify') return { text: plan.clarification || 'Which earlier conversation should I check?' };
  if (plan.route === 'chat' && !isRecheck) {
    return { text: await providers.ask('chat', { request: text, recent: recent.map(view) }) };
  }
  if (!providers.canSearch) return { text: 'Add TAVILY_API_KEY to .env to check current web sources.' };

  if (isRecheck || plan.route === 'recheck') {
    const prior = candidates.find((entry) => entry.id === plan.priorId && entry.role === 'assistant' && !entry.payload?.fixture);
    const shortlist = chooseShortlist(candidates.filter((entry) => !entry.payload?.fixture), prior, plan, text);
    if (!prior && !shortlist) return { text: day
      ? `I couldn’t identify an earlier answer from ${day.date} to verify. Which topic or chat should I use?`
      : 'I couldn’t identify the earlier answer to verify. What topic or date should I look for?' };
    const thread = store.messages((shortlist ?? prior).conversation, 100);
    const preceding = prior && thread.slice(0, thread.findIndex((entry) => entry.id === prior.id))
      .findLast((entry) => entry.role === 'user' && entry.id !== id);
    const entities = uniqueEntities(shortlist?.payload.shortlist ?? (plan.entities.length ? plan.entities : prior?.payload?.entities ?? []));
    const pricing = priceRequest.test(text) || ['pricing', 'both'].includes(plan.focus);
    const releases = releaseRequest.test(text) || ['release', 'both'].includes(plan.focus);
    const since = day?.date ?? localDate((shortlist ?? prior).at, timeZone);
    const relevantPrior = !shortlist || shortlist.conversation === prior?.conversation ? prior : null;
    const recalled = [...new Map([shortlist, isRecall && preceding, relevantPrior].filter(Boolean).map((entry) => [entry.id, entry])).values()];
    if (entities.length && (pricing || releases)) {
      const baseline = shortlist ? thread.filter((entry) => entry.at <= shortlist.at && entry.payload?.prices?.length).at(-1) : prior;
      return checkEntities({ providers, entities, baseline,
        recall: [...new Map([...recalled, baseline].filter(Boolean).map((entry) => [entry.id, entry])).values()],
        since, today: localDate(at, timeZone), request: text, pricing, releases });
    }
    const recall = recalled.map(view);
    if (!plan.query.trim()) return { text: 'I found the earlier conversation. Which fact or topic should I check on the web?',
      payload: { recall } };
    const sources = sourceBundle(await runSearches(providers, [{ query: plan.query }]));
    if (!sources.length) return { text: 'I found the earlier conversation, but the web search returned no usable evidence to recheck it.',
      payload: { recall } };
    const update = await providers.ask('generalRecheck', {
      request: text, prior: view(prior ?? shortlist), earlierEvidence: prior?.payload?.sources ?? [],
      entities, since, sources,
    });
    return { text: update.text, payload: {
      recall, sources: sourcesForAnswer(update, [...(prior?.payload?.sources ?? []), ...sources]), entities,
    } };
  }

  if (!plan.query.trim()) return { text: 'What specific topic should I look up on the web?' };
  const results = await runSearches(providers, [{ query: plan.query }]);
  const sources = sourceBundle(results);
  if (!sources.length) return { text: 'The search returned no usable sources. Try a more specific question or try again.' };
  const answer = await providers.ask('research', { request: text, sources });
  const prices = validatePrices(answer.prices, sources);
  const cited = new Set([...answer.citationIds, ...prices.map(({ sourceId }) => sourceId)]);
  return { text: answer.text, payload: { sources: sources.filter(({ id: sourceId }) => cited.has(sourceId)),
    prices, entities: uniqueEntities(answer.entities) } };
}
