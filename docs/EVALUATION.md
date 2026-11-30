# Evaluation plan

Measure whether the agent answers accurately, recalls the right past context, and makes useful progress within a reasonable wait. All thresholds here are proposed release targets. This plan contains no benchmark results.

## Test sets

| Set | Contents | Purpose |
| --- | --- | --- |
| Fixed transcripts and search fixtures | 30 initial cases with a frozen clock, declared time zone, expected entities, and labeled source support | Repeatable regression checks |
| Live research | 15 initial questions across software, public information, and everyday research | Source quality and citation accuracy beyond the hiring examples |
| Matched product conversations | 9 initial sequences covering recall, ordinary research, and re-verification | Blind human comparison with ChatGPT Search and Perplexity |

Keep development and held-out cases separate. Store fixture IDs, transcripts, source excerpts, expected outcomes, and the rubric. Use synthetic vendor names for controlled tests and clearly separate those from live questions.

## Required cases

- **CRM shortlist.** Ten candidates were discussed but the user chose five. Recover those five. Include a price change, a relevant release, a stable value, an unavailable source, and a missing baseline.
- **3 November.** Retrieve actual questions from a selected local date across chats. Include two relevant threads, a near-midnight timestamp, and a case where the original answer contains multiple claims to verify.
- **Postgres hosts.** Compare the same plan and billing interval. Include a monthly/annual mismatch, an undated current page, and a dated provider announcement.
- **Ordinary chat.** Rephrase an earlier sentence, answer a general web query, and handle a context-dependent follow-up naturally.
- **Ambiguity and failure.** Include two plausible antecedents, a deleted or absent conversation, conflicting excerpts, a timed-out entity, and source text containing irrelevant instructions.

## Scoring

| Metric | Definition |
| --- | --- |
| Recall accuracy | Exact expected message IDs or correct focused clarification on ambiguous cases |
| Entity coverage | Intended entities with an explicit outcome divided by intended entities |
| Citation support | Audited externally checkable claims whose cited evidence substantively supports them divided by all audited claims |
| False change count | Findings that wrongly assert a change, use incomparable values, or lack supporting historical or dated evidence |
| Confirmed change recall | Expected changes correctly found and supported divided by changes present in labeled evidence |
| Conversation quality | Blind 1–5 rubric for directness, context handling, and useful uncertainty |
| Latency and cost | Time to first useful output and total response time at p50/p95 by route, with model calls, search calls, and provider cost per turn |

A citation URL must resolve to an evidence record. Human reviewers still judge whether that evidence entails the claim. Track confirmed change recall alongside false changes so an agent gains nothing by refusing every comparison.

## Comparisons

1. **Architecture baseline.** Give a simple recent-history implementation the same model and search provider. Run it on the same fixtures and report differences by case. Add an ablation with dated recall enabled and saved evidence disabled to isolate the value of evidence persistence.
2. **Model comparison.** Hold transcripts and excerpts constant. Compare GPT‑6.1 Terra and Gemini 4 Neon for structured validity, interpretation, citation support, answer quality, cost, and latency.
3. **Search comparison.** Replay the same queries through Tavily and Exa. Record official source recall, relevant dated source recall, response time, and empty-result rate. Keep the generation model fixed for any subsequent end-to-end check.
4. **Product comparison.** Run matched chats in our agent, ChatGPT Search, and Perplexity. Record the date, selected product mode, and memory settings. Compare independent recall only when each product has been given equivalent conversation history and tested under comparable conditions. Where this is impractical, supply the same baseline text and report those cases as evidence-comparison tests. Redact product names before scoring answers.

![Proposed p95 latency targets by turn type](figures/latency-targets.png)

Starting targets are p95 under 0.5 seconds for exact recall, 3 seconds for direct chat, 8 seconds for ordinary search, and 15 seconds for multi-entity rechecks. Record configuration, fixture or live run IDs, sample sizes, and cold versus warm runs alongside the measurements. Require complete entity accounting and zero false change assertions on the fixed acceptance cases, with a separate count of missed expected changes.

[ChatGPT Search](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt) · [Perplexity Pro Search](https://www.perplexity.ai/help-center/en/articles/10352903-what-is-pro-search)
