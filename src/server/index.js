import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openStore } from '../memory/store.js';
import { explicitShortlist } from '../memory/shortlist.js';
import { answerTurn } from './agent.js';
import { createProviders } from './providers.js';
import { seedDemo } from './demo.js';
import { seedCrm } from './crm-example.js';

const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
]);
const profilePattern = /^[\da-f-]{36}$/;
const clientDir = new URL('../client/', import.meta.url);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new HttpError(415, 'Use application/json.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 16_000) throw new HttpError(413, 'This request is too large.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new HttpError(400, 'Invalid JSON.'); }
}

function timeZone(value) {
  if (typeof value !== 'string' || value.length > 80) return 'UTC';
  try { return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone; }
  catch { throw new HttpError(400, 'Use a valid time zone.'); }
}

export function createApp({ database, providers, clock = Date.now }) {
  const store = openStore(database);
  const active = new Set();
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const profileCookie = req.headers.cookie?.split(/;\s*/)
      .find((value) => value.startsWith('minimi_profile='))?.slice('minimi_profile='.length);
    const profile = profilePattern.test(profileCookie || '') ? profileCookie : randomUUID();
    if (profile !== profileCookie) res.setHeader('Set-Cookie',
      `minimi_profile=${profile}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");
    const json = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(value));
    };
    try {
      if (req.method === 'GET' && path === '/favicon.ico') {
        res.writeHead(204);
        return res.end();
      }
      if (req.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
        return res.end(await readFile(new URL(file, clientDir)));
      }
      if (req.method === 'GET' && path === '/api/conversations') {
        return json(200, { conversations: store.list(profile), live: providers.canPlan && providers.canSearch });
      }
      if (req.method === 'GET' && path.startsWith('/api/conversations/')) {
        const id = path.slice('/api/conversations/'.length);
        if (!store.has(profile, id)) throw new HttpError(404, 'Conversation not found.');
        return json(200, { messages: store.messages(id) });
      }
      if (req.method === 'POST' && path === '/api/demo') {
        const input = await body(req);
        const seed = input?.scenario === 'crm' ? seedCrm : seedDemo;
        return json(201, seed(store, profile, clock(), timeZone(input?.timeZone)));
      }
      if (req.method === 'POST' && path === '/api/chat') {
        const input = await body(req);
        const text = input?.text?.trim?.();
        if (typeof text !== 'string' || !text || text.length > 5000) throw new HttpError(400, 'Enter a message between 1 and 5,000 characters.');
        const zone = timeZone(input.timeZone);
        const conversation = input.conversation ?? store.create(profile, text.slice(0, 64));
        if (typeof conversation !== 'string' || !store.has(profile, conversation)) throw new HttpError(404, 'Conversation not found.');
        if (active.has(conversation)) throw new HttpError(409, 'This conversation already has a turn in progress.');
        active.add(conversation);
        try {
          const shortlist = explicitShortlist(text);
          const message = store.append(conversation, 'user', text, clock(), shortlist.length ? { shortlist } : null);
          let answer;
          try { answer = await answerTurn({ store, providers, profile, message, timeZone: zone, demoPriorId: input.demoPriorId }); }
          catch (error) {
            console.error(error.message);
            answer = { text: 'I saved your question, but couldn’t complete the lookup. Try sending it again.' };
          }
          const reply = store.append(conversation, 'assistant', answer.text, clock(), answer.payload);
          return json(200, { conversation, message, reply });
        } finally {
          active.delete(conversation);
        }
      }
      return json(404, { error: 'Not found.' });
    } catch (error) {
      if (!error.status) console.error(error);
      return json(error.status ?? 500, { error: error.status ? error.message : 'The request could not be completed.' });
    }
  });
  server.on('close', () => store.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const server = createApp({
    database: process.env.MINIMI_DB_PATH || '.data/minimi.sqlite',
    providers: createProviders({ modelKey: process.env.OPENAI_API_KEY, searchKey: process.env.TAVILY_API_KEY,
      model: process.env.OPENAI_MODEL || 'gpt-6.1-terra' }),
  });
  const port = Number(process.env.PORT || 3000);
  server.listen(port, '127.0.0.1', () => console.log(`Minimi chat is running at http://127.0.0.1:${port}`));
}
