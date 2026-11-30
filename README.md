# Minimi hiring challenge

A design-first submission for a conversational web-search agent with dated memory. Ask a normal research question, then return in a new chat to ask what changed since the original conversation. The agent should recover the right context, check the web, and connect each reported change to evidence.

**Project status:** Architecture and evaluation plan. The application, provider integrations, and benchmark results are pending. The intended launch contract is Node.js 24, `npm install`, and `npm run dev`.

![Architecture overview showing conversation recall, bounded web search, and evidence validation](docs/figures/architecture.png)

| Document | What it covers |
| --- | --- |
| [DESIGN.md](DESIGN.md) | One-page reviewer summary |
| [Architecture](docs/ARCHITECTURE.md) | Product goals, turn pipeline, data model, provider interfaces, and failure behavior |
| [Evaluation](docs/EVALUATION.md) | Fixtures, baselines, scoring, product comparisons, and latency targets |
| [Build plan](docs/BUILD-PLAN.md) | Implementation order, repository layout, acceptance criteria, and submission checklist |

[Minimi application and challenge](https://binary.so/YIrD8L5)
