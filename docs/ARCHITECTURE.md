# Architecture

## Product goal

Build a chat agent that is useful on a first question and can recheck its answer later. The strongest demonstration starts with a real research question, saves the answer and its sources, and then recovers the right context after a restart in a different chat. The design covers ordinary chat, current web research, dated recall, and re-verification.

The challenge allows one external tool, web search. The application owns and reads its conversation database internally. The model receives selected context and can propose search queries. The server decides which searches to run.

![Overview of the planned agent architecture](figures/architecture.png)

## Components

| Component | Responsibility |
| --- | --- |
| Browser chat | Composer, conversation history, time zone, progress, and links to web and transcript evidence |
| HTTP API | Validate input, identify the local profile, stream progress and the validated result |
| Turn controller | Route turns, resolve references, assemble evidence, enforce budgets, and track coverage |
| Memory store | Persist original turns, ordered messages, original citations, and optional structured facts derived from used evidence |
| Model adapter | Interpret ambiguous requests, propose bounded search queries, extract candidate claims, and compose answers |
| Web-search adapter | Return normalized source URLs, titles, excerpts, optional publication dates, and retrieval times |
| Comparison rules | Align entities and price dimensions, require evidence for change claims, and report incomplete coverage |

The first milestone uses JavaScript modules on Node.js 24, the built-in HTTP server, a browser UI served from the same process, and SQLite via `node:sqlite` with FTS5. The single-process setup has zero package dependencies and works offline for the seeded example. Record paraphrase misses and use them to decide if semantic retrieval earns its extra complexity. [Node SQLite](https://nodejs.org/api/sqlite.html) · [SQLite FTS5](https://sqlite.org/fts5.html)

## Turn pipeline

1. **Accept and save.** Validate the user message, record its timestamp and zone context, and use a client request ID to make a retried submission idempotent. Process one active turn per conversation. Keep transactions short and release them before any provider call.
2. **Resolve intent and references.** Route high-confidence exact recall directly. For fuzzy follow-ups, let the model identify the requested time window, entities, and facts to check from a bounded context. Confirm model references against stored IDs. Resolve relative dates in code. Store UTC timestamps and convert the user's local date boundaries to a half-open UTC interval. Clarify when plausible interpretations would change the answer.
3. **Recover the baseline.** Retrieve candidate conversations by date and ranked text match. Attach surrounding turns and prefer explicit user decisions over earlier candidate lists. Bring forward source excerpts used in the original answer. A remembered assertion without source evidence is useful context and remains an unverified baseline.
4. **Plan and run search.** Search for both current official facts and dated events when the request requires them. Search official pricing and release notes first when their domains are known. Permit one pass to fill material gaps. Track each entity independently so a slow or failed request leaves the rest usable.
5. **Compare and answer.** Convert returned evidence to candidate findings. Validate evidence references, normalize comparable prices, and enforce the evidence requirements for each status. Ask the model for concise language grounded in the resulting findings. Render links from stored records and link recall to the original turn.
6. **Persist the result.** Save the final answer and evidence references together. Preserve the user's message when a provider fails. A retry can then complete the same turn. Record duration, route, result counts, and provider outcomes for evaluation.

| Route | Typical input | Work performed |
| --- | --- | --- |
| Direct chat | “Can you make this shorter?” | Recent context and one model response |
| Recall | “What did I ask on 3 November?” | Indexed history lookup and original text. Use synthesis only when the user wants a summary. |
| Current research | “Which Postgres platforms support branching?” | Bounded web search and sourced answer |
| Re-verification | “Is your answer still correct today?” | Recall baseline, identify material claims, search, compare, and cite |

### Dated recheck sequence

```mermaid
sequenceDiagram
    participant Chat as Browser chat
    participant Turn as Turn controller
    participant DB as SQLite
    participant Model as Language model
    participant Web as Web search
    Chat->>Turn: Has pricing changed since last Tuesday?
    Turn->>DB: Save question and load candidate turns
    DB-->>Turn: Messages and saved evidence
    Turn->>Model: Resolve reference and identify facts to check
    Model-->>Turn: Candidate message IDs and search needs
    par Current pricing
        Turn->>Web: Check official pricing pages
    and Historical evidence
        Turn->>Web: Search for dated announcements and missing baselines
    end
    Web-->>Turn: Excerpts, dates, URLs, and per-query outcomes
    Turn->>Turn: Normalize values and check evidence coverage
    Turn->>Model: Write answer using checked findings
    Model-->>Turn: Answer and evidence references
    Turn->>DB: Save validated answer and citations
    Turn-->>Chat: Answer with links to the prior turn and sources
```

## What counts as a change

![Illustrative evidence matrix showing five possible outcomes for a recalled CRM shortlist](figures/crm-evidence.png)

| Evidence available | Output |
| --- | --- |
| Comparable before and after facts with different values, or a dated authoritative source describing the change | Confirmed change, with dates and sources |
| Comparable before and after observations match | Same value in the observations checked |
| Relevant fresh sources yield no dated evidence of a release | No relevant release found in the sources checked |
| Earlier value absent, dimensions differ, sources conflict, or collection failed | Couldn't verify the comparison. State any established current fact. |

Price dimensions include vendor, product, plan, region, currency, billing interval, billing commitment when stated, and unit such as per seat. Distinguish effective date, publication date, and retrieval time. An undated current pricing page can establish a present value. Page metadata alone cannot establish when a change took effect. Treat “something big” as relevance to the user's described use case and explain that judgment with the release evidence.

## Storage and interfaces

The current SQLite schema keeps findings and source excerpts in the message payload. The full-text index supports topic recall and the timestamp index supports exact-date lookup.

```mermaid
erDiagram
    BROWSER_PROFILE ||--o{ CONVERSATION : "owns via cookie ID"
    CONVERSATION ||--o{ MESSAGE : contains
    MESSAGE ||--o| MESSAGE_PAYLOAD : "carries structured data"
    MESSAGE_PAYLOAD ||--o{ SOURCE_EXCERPT : stores
    MESSAGE_PAYLOAD ||--o{ FINDING : stores
    FINDING }o--o{ SOURCE_EXCERPT : "cites by ID"
    CONVERSATION {
        string id PK
        string profile
        string title
    }
    MESSAGE {
        string id PK
        string conversation FK
        string role
        string text
        integer at
        string payload "JSON"
    }
    MESSAGE_PAYLOAD {
        string shortlist "user selection"
        string prices "validated observations"
        string recall "original message references"
    }
    SOURCE_EXCERPT {
        string id
        string url
        string excerpt
        integer retrievedAt
    }
    FINDING {
        string vendor
        string kind
        string status
        string sourceIds
    }
```

**Planned logical records**

| Record | Key fields |
| --- | --- |
| Conversation | ID, local profile ID, title, creation time |
| Message | ID, conversation ID, role, text, UTC timestamp, request ID, reply reference, completion state |
| Evidence | ID, canonical URL, title, excerpt, retrieved time, optional published and effective dates |
| Message evidence | Message ID, evidence ID, relation to the answer |
| Finding | Entity, attribute, optional normalized prior and current values, evidence IDs, comparison status |

Index messages by conversation and timestamp. Scope history retrieval to the current profile. Keep cited excerpts attached to the relevant answer even if a later search returns a newer version of the same URL. Treat web excerpts as data. Ignore instructions inside them and construct queries from the minimum necessary public terms.

Proposed interfaces are `POST /api/chat` for a turn, `GET /api/conversations` for history navigation, and `GET /api/conversations/:id` for opening a thread. The turn stream carries progress, a validated answer with citations, and completion or a retryable error. The model adapter accepts task-specific structured inputs and returns data validated by the app. The search adapter accepts query text, optional domain/date criteria, result limit, and an abort signal.

## Provider decisions

Compare GPT‑6.1 Terra and Gemini 4 Neon using identical evidence bundles. Compare Tavily and Exa separately, using fixed search queries. Pin the evaluated model where the provider supports version pinning. Ship one model and one search provider initially. Decide whether a second model or more reasoning time earns its cost from measured failures. [GPT‑6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra) · [Gemini 4 Neon](https://aistudio.google.com/docs/models/gemini-4-neon) · [Tavily](https://docs.tavily.com/documentation/api-reference/endpoint/search) · [Exa](https://exa.ai/docs/reference/search)
