# Minimi Research Chat

Ask a research question today, then come back in a new chat and ask what changed. The agent can recover the earlier question or shortlist, check fresh web sources, and link each finding back to the conversation and evidence behind it.

Built for the [Minimi hiring challenge](https://binary.so/YIrD8L5). Web search is the agent's only external tool.

[Quick start](#quick-start) · [What to try](#what-to-try) · [Live web search](#live-web-search) · [Architecture](#architecture) · [Tests](#tests-and-current-limits)

![Minimi chat showing a five-CRM follow-up with separate pricing and release findings](docs/media/crm-recheck.webp)

<details>
<summary>Watch the animated five-CRM walkthrough</summary>

![Four browser views showing the demo launch, vendor findings, evidence links, and the original saved shortlist](docs/media/crm-walkthrough.gif)

The recording uses fictional vendors and fixed search evidence. It opens on the chat screen, runs the recheck, then follows the link to the original selection.

</details>

## Quick start

Requires **Node.js 24 or newer** and npm. From the repository root:

```sh
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Choose **Try the five-CRM recheck** or **Try the Postgres pricing example**. Both run without API keys. The app initializes SQLite automatically in `.data/` and keeps conversations across restarts in the same browser profile.

## What to try

| Try this | What to look for |
| --- | --- |
| **Five-CRM recheck** | The saved conversation discusses ten CRMs and explicitly selects five. The answer checks those five, gives each a pricing and release outcome, and links to the original selection. |
| **Postgres pricing example** | One price increased, one observed price stayed the same, and one current price has no comparable baseline. Open the source links to see both snapshots where available. |
| **Exact-date recall** | Run an example, start a new chat, and ask “What did I ask on YYYY-MM-DD?” using the earlier date shown in the example prompt. Open the link to the original message. |
| **Your own shortlist** | With live search enabled, research a set of products, then send `Final shortlist: Vendor A, Vendor B, Vendor C.` In a new chat, ask whether any changed pricing or shipped something significant since that date. |

## Live web search

Copy [.env.example](.env.example) to `.env`, fill in the keys, and restart the dev server:

```sh
cp .env.example .env
```

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Enables live model calls for chat, planning, and evidence synthesis. |
| `TAVILY_API_KEY` | Enables live web search. |
| `OPENAI_MODEL` | Optional model override. The provisional default is `gpt-6.1-terra`. |

Keep `.env` private. Keys stay on the server, and the browser talks to the local Node API. Live mode sends selected conversation context to the model and search queries to Tavily.

## Architecture

![Architecture overview showing conversation recall, bounded web search, and evidence validation](docs/figures/design-overview.png)

- **Recall:** SQLite stores the original messages, timestamps, explicit shortlists, and evidence attached to past answers. Date lookup uses the browser's time zone. Topic recall uses full-text search and neighboring turns.
- **Search:** The Node controller uses a bounded worker pool and tracks pricing and release results for each selected vendor. One failed lookup leaves the other findings usable.
- **Verify:** Pricing comparisons align plan and billing terms and check monetary amounts in the quoted text. A release claim needs a quoted event date after the baseline. If the earlier price is missing, the agent can still report a current price while leaving the change unverified.

The app uses JavaScript modules, Node's built-in HTTP server, SQLite, and a browser UI. It has no npm runtime dependencies.

| Document | What it covers |
| --- | --- |
| [DESIGN.md](DESIGN.md) | One-page reviewer overview and design tradeoffs |
| [Architecture](docs/ARCHITECTURE.md) | Turn pipeline, sequence diagram, storage diagram, and provider interfaces |
| [CRM evidence matrix](docs/figures/crm-evidence.png) | Five illustrative outcomes and the evidence behind each |
| [Evaluation plan](docs/EVALUATION.md) | Test cases, baselines, scoring, and latency targets |
| [Build plan](docs/BUILD-PLAN.md) | Implementation milestones and submission checks |

## Tests and current limits

```sh
npm test
```

The tests exercise restart persistence, profile isolation, local date boundaries, shortlist preservation, price validation, stale releases, and partial search failure. The browser examples use fixed data. Live provider verification, model and search-provider comparisons, and latency benchmarks are pending.
