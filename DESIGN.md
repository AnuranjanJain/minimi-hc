# Design

## What it does

A conversational agent with one external tool, web search. It answers ordinary research questions and can revisit a previous answer. When asked what changed since Monday, it recovers the exact conversation and entities, checks fresh sources, and links the findings to both the earlier chat and the supporting evidence.

## How it works

A TypeScript controller routes turns through direct chat, history lookup, current research, or re-verification. SQLite stores original messages with timestamps and evidence excerpts attached to research answers. Explicit dates use an indexed lookup in the user's time zone. Topic references use full-text retrieval and neighboring turns. The model interprets fuzzy references and writes the answer.

The controller makes bounded parallel searches through one web-search adapter. Change checks look for current facts and dated events. The app validates evidence references and structured comparisons before rendering citations. A current price establishes today's value. A price change additionally needs a comparable baseline or direct dated evidence of the change.

## Why this design

The transcript preserves what the user actually asked. Saving the source excerpt when first answering preserves the evidence available at that time, including text a vendor may later overwrite. Code owns entity coverage, search budgets, date calculations, and factual comparison rules. The model handles interpretation and synthesis through a replaceable interface. Exact recall can complete without a model or web request.

## Alternatives considered

A recent-history prompt is the baseline for measuring architecture gains. Hosted search simplifies setup, while a dedicated search adapter gives the controller visibility into source coverage and query deadlines. Embedding retrieval could improve paraphrase recall. SQLite timestamps and full-text search are the first implementation because the examples depend strongly on dates, known topics, and named entities.

## Verification and another week

Test fixed scenarios for exact recall, changed pricing, conflicting sources, and absent baselines. Run live comparisons against a same-provider baseline, ChatGPT Search, and Perplexity. Measure evidence support, entity coverage, and latency. Select the default model and search provider from controlled comparisons. With another week, use evaluation failures to choose between better paraphrase retrieval and better historical evidence discovery.

*Design proposal. Performance and benchmark results will be added after implementation.*
