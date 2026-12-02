# Design

A conversational agent that can reopen a past answer and check whether it still holds. When asked what changed since Monday, it recovers the user's original shortlist, searches the web for each selected product, and links its findings to the earlier chat and the evidence.

[![Agent flow from dated recall to parallel web search, with separate pricing and release evidence checks](docs/figures/design-overview.png)](docs/figures/design-overview.png)

[System diagram](docs/figures/architecture.png) · [Turn sequence](docs/ARCHITECTURE.md#dated-recheck-sequence) · [Storage diagram](docs/ARCHITECTURE.md#storage-and-interfaces) · [CRM evidence matrix](docs/figures/crm-evidence.png) · [Latency targets](docs/figures/latency-targets.png)

## Why this architecture

SQLite keeps the original messages, dates, explicit shortlists, and source excerpts. Exact recall can return directly from the transcript. The model interprets ambiguous references and synthesizes research. The Node controller owns search budgets and vendor coverage. Code checks price terms and dated release evidence before rendering change findings. Saving the original excerpt makes a later comparison possible even if the vendor edits the page.

## Alternatives considered

A recent-history prompt is a useful baseline, but it can lose an older selection or price. Hosted search simplifies setup, while the dedicated adapter lets the controller inspect per-vendor coverage and handle partial failures. Full-text search with timestamp indexes keeps recall local. Embeddings would be worth testing if paraphrases regularly miss the right conversation.

## Verification and another week

Fixed tests cover dated recall, shortlist preservation, pricing mismatches, stale releases, and partial search failure. Live provider selection and performance comparisons are pending. With another week, I’d judge live cases against a same-provider baseline and use the failures to prioritize better paraphrase recall or historical evidence discovery.
