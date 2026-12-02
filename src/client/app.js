const $ = (selector) => document.querySelector(selector);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const time = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const history = $('#conversations');
const thread = $('#messages');
const status = $('#status');
let selected = null;
let pending = false;

async function api(path, input) {
  const response = await fetch(path, input === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
  return result;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function messageLink(entry) {
  const link = element('a', entry.text);
  link.href = `/?chat=${encodeURIComponent(entry.conversation)}#message-${entry.id}`;
  link.addEventListener('click', async (event) => {
    if (pending || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      await openChat(entry.conversation);
      document.getElementById(`message-${entry.id}`)?.scrollIntoView({ block: 'center' });
    } catch (error) { status.textContent = error.message; }
  });
  return link;
}

function renderText(parent, value, validIds) {
  const parts = value.split(/(\[[\w-]+\])/g);
  for (const part of parts) {
    const id = part.startsWith('[') ? part.slice(1, -1) : null;
    if (id && validIds.has(id)) {
      const link = element('a', `[${validIds.get(id).number}]`, 'inline-cite');
      link.href = `#${validIds.get(id).anchor}`;
      parent.append(link);
    } else {
      parent.append(document.createTextNode(part));
    }
  }
}

function renderMessage(entry) {
  const item = element('article', '', `message ${entry.role}`);
  item.id = `message-${entry.id}`;
  item.append(element('p', `${entry.role === 'user' ? 'You' : 'Minimi'} · ${time.format(entry.at)}`, 'byline'));
  const payload = entry.payload ?? {};
  const sources = payload.sources ?? [];
  const citations = new Map(sources.map((source, index) => [
    source.id, { number: index + 1, anchor: `source-${entry.id}-${index + 1}` },
  ]));
  const prose = element('p', '', 'prose');
  renderText(prose, entry.text, citations);
  item.append(prose);
  if (payload.fixture) item.append(element('p', 'Fictional example · saved sample sources', 'sample-label'));
  const groups = Map.groupBy(payload.findings ?? [], (finding) => finding.vendor);
  for (const [vendor, findings] of groups) {
    const row = element('section', '', 'finding');
    row.append(element('strong', vendor));
    for (const finding of findings) {
      const section = element('div', '', 'finding-category');
      const heading = element('div', '', 'finding-title');
      heading.append(element('span', finding.kind || 'Pricing'), element('span', finding.status, 'finding-status'));
      section.append(heading, element('p', finding.detail));
      for (const id of finding.sourceIds) {
        const citation = citations.get(id);
        if (!citation) continue;
        const link = element('a', `Source ${citation.number}`, 'finding-link');
        link.href = `#${citation.anchor}`;
        section.append(link);
      }
      row.append(section);
    }
    item.append(row);
  }
  for (const recalled of payload.recall ?? []) {
    const block = element('div', '', 'recall');
    block.append(element('span', `Earlier chat · ${time.format(recalled.at)}`), messageLink(recalled));
    item.append(block);
  }
  if (sources.length) {
    const details = element('details', '', 'sources');
    details.open = true;
    details.append(element('summary', `Sources (${sources.length})`));
    sources.forEach((source, index) => {
      const block = element('div', '', 'source');
      block.id = citations.get(source.id).anchor;
      const title = element(source.url ? 'a' : 'span', `${index + 1}. ${source.title}`);
      if (source.url) {
        title.href = source.url;
        title.target = '_blank';
        title.rel = 'noopener noreferrer';
      }
      const retrieved = source.retrievedAt
        ? element('p', 'Retrieved ' + time.format(source.retrievedAt), 'source-date')
        : null;
      block.append(title, element('p', source.excerpt));
      if (retrieved) block.append(retrieved);
      details.append(block);
    });
    item.append(details);
  }
  thread.append(item);
}

async function listChats() {
  const { conversations, live } = await api('/api/conversations');
  $('#mode').textContent = live ? 'Web search ready' : 'Demo mode';
  history.replaceChildren(...conversations.map((conversation) => {
    const button = element('button', conversation.title, 'history-item');
    if (conversation.id === selected) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', async () => {
      if (pending) return;
      try { await openChat(conversation.id); }
      catch (error) { status.textContent = error.message; }
    });
    return button;
  }));
}

async function openChat(id) {
  const messages = id ? (await api(`/api/conversations/${id}`)).messages : [];
  selected = id;
  thread.replaceChildren();
  $('#welcome').hidden = Boolean(id);
  messages.forEach(renderMessage);
  await listChats();
}

function busy(value, label = '') {
  pending = value;
  $('#send').disabled = value;
  for (const button of document.querySelectorAll('[data-demo]')) button.disabled = value;
  status.textContent = label;
}

async function send(text, demoPriorId) {
  busy(true, demoPriorId ? 'Checking the saved example…' : 'Working on your question…');
  try {
    const result = await api('/api/chat', { text, timeZone: zone, conversation: selected, demoPriorId });
    selected = result.conversation;
    $('#welcome').hidden = true;
    renderMessage(result.message);
    renderMessage(result.reply);
    $('#prompt').value = '';
    $('#scroll').scrollTop = $('#scroll').scrollHeight;
    busy(false);
    await listChats();
  } catch (error) {
    busy(false, error.message);
  }
}

$('#new-chat').addEventListener('click', async () => {
  if (pending) return;
  try { await openChat(null); $('#prompt').focus(); }
  catch (error) { status.textContent = error.message; }
});
$('#composer').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('#prompt').value.trim();
  if (!pending && text) void send(text);
});
$('.examples').addEventListener('click', async (event) => {
  if (pending) return;
  const button = event.target.closest('[data-demo]');
  if (!button) return;
  busy(true, 'Loading the saved example…');
  try {
    const demo = await api('/api/demo', { timeZone: zone, scenario: button.dataset.demo });
    await openChat(demo.conversation);
    await send(demo.prompt, demo.priorId);
  } catch (error) { busy(false, error.message); }
});

try {
  await openChat(new URLSearchParams(location.search).get('chat'));
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
} catch (error) {
  await listChats();
  status.textContent = error.message;
}
