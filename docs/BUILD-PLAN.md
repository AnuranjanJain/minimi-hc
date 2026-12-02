# Build and submission plan

## 1. Ground the project in one complete flow

Build the Node.js 24 development entry point, a minimal browser UI, a Node HTTP API, and SQLite schema setup. Seed a fixed Postgres-hosting conversation with three vendors. Implement exact date lookup and cross-chat retrieval. Retrieve the same original message IDs after a process restart.

Add the model and web-search adapters, using one model and one search provider for the first live run. Persist the evidence used in an answer. Complete the dated follow-up with one confirmed price change, one comparable stable price, and one unavailable baseline.

## 2. Expand beyond the first scenario

- Implement the full routing paths for direct chat, recall, current research, and re-verification.
- Add per-entity query coverage, bounded search concurrency, deadlines, cancellation, and progressive status.
- Handle ambiguous references, time zones, billing mismatches, conflicting evidence, and partial provider failure.
- Add conversation links, readable citations, and clear messages for missing provider keys or failed searches.
- Verify the three cases published in the brief and test incidental follow-ups through the browser.

## 3. Measure and choose defaults

Run fixed search fixtures, live cases, model and search comparisons, and a same-provider architecture baseline. Record sample sizes and raw results. Review citation support by hand for selected claims. Set the shipped model and search provider from those results and update the reviewer summary with the main tradeoff and measured outcome.

## Proposed source layout

| Path | Purpose |
| --- | --- |
| `src/server/` | HTTP API, turn orchestration, model and search adapters |
| `src/memory/` | SQLite schema, migrations, retrieval, and persistence |
| `src/evidence/` | Evidence records, normalization, and comparison rules |
| `src/client/` | Chat interface and citation links |
| `tests/` | Unit, integration, and browser acceptance tests |
| `eval/` | Fixed cases, baseline runner, live prompts, and measured outputs |

## Submission checklist

- Public GitHub repository with the working agent and one-page `DESIGN.md` on the default branch.
- Confirm that a reviewer can run `npm install` and then `npm run dev` from a fresh checkout. Document Node.js and configuration in the root README.
- List every required provider key in `.env.example`. Keep real keys and local conversation data out of Git.
- Test all three Minimi prompts from the browser. Recheck cross-chat recall after restart, citations, and a partial search failure.
- Add the GitHub link to the application along with three ranked previous projects and a video of up to 60 seconds.

[Official application](https://binary.so/YIrD8L5)
