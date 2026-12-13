# ChatGPT plan capability probe

14 December 2026 · **Measured** with the learner's own ChatGPT plan, with consent. Script: `scripts/probe-plan-capabilities.ts`. Plan scopes were granted, and the probe's refresh token was revoked afterwards. No tokens, identity claims or account IDs were stored.

**One sample per row.** Timings are from a single request each over a home connection. Treat them as indications, not percentiles. M0 timing marks will collect at least 20 samples per configuration.

## Models listed for this account

In list order, which is the order the app's `auto` choice uses:

`gpt-6.3-astra`, `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-luna`

## Feature support on `POST /v1/responses` (stream: true, store: false)

| Test | Result | Notes |
|---|---|---|
| Plain text | **Works** | |
| Teaching actions as a JSON array in plain text (today's method) | **Works**, parsed | `gpt-6.3-astra` used 55 reasoning tokens before answering |
| `text.format` = `json_schema`, strict | **Works**, parsed | Schema followed exactly, including `null` for unused fields |
| Function tools, top level | **Accepted.** Arguments stream (`response.function_call_arguments.delta`) and each call completes at `response.output_item.done`. | **Only one tool call per response.** The model stops after `say` and waits for the tool result. Several actions would need several round trips. |
| Function tools inside `{ "type": "namespace", "name", "description", "tools": [...] }` | **Accepted**, same behaviour | Confirms the namespace shape, which the docs don't publish |
| Guessed `additional_tools` input item | Rejected: 400 `missing_required_parameter` `input[0].role` | The probe guessed the shape. Not needed. |
| `reasoning: { effort: "low" }` | **Accepted** | |
| `prompt_cache_key` | **Accepted** | `cached_tokens` 0 because the prompt was tiny. Caching on long prompts is still unverified. |
| Reported model | Matched the requested model every time | |

## Timing for a realistic teaching turn

Interruption question with 36 tiles shown as 2 × 18, asking for 3–5 actions:

| Model | Format | First text | **First complete action** | Done |
|---|---|---|---|---|
| gpt-6.3-astra | JSON in plain text | 5.86 s | 6.08 s | 7.63 s |
| gpt-6.3-astra | **json_schema** | 2.59 s | **3.18 s** | 4.61 s |
| gpt-6.2-sol | JSON in plain text | 2.12 s | **2.12 s** | 3.70 s |
| gpt-6.2-astra | JSON in plain text | 1.92 s | **2.28 s** | 3.56 s |

Trivial one-sentence prompts on `gpt-6.3-astra` took 1.8–3.5 s to first text across three requests.

## Decisions this settles

1. **Streamed teaching actions will use `json_schema` (strict) plus the incremental array extractor**, not function tools. Tools produce one action per request, which would multiply round trips and plan usage. Schema mode was also the fastest configuration for the default model, because it reasoned less before answering.
2. **Actions may arrive before the sentence they illustrate.** Models often emitted `highlight` before the first `say`. The protocol therefore needs an anchor `at: "next"`: hold the operation and start it with the next sentence. Today's rule, that an anchor may only refer to an earlier sentence, is too strict.
3. **The conversation-latency target T6 (≤3.0 s median) is at risk.**
   - Budget: endpoint about 0.7 s, transcription about 0.3 s (Measured), first action 2.1–3.2 s (this probe), first Kokoro audio not yet measured.
   - Estimated total: **about 3.5–4.5 s** before Kokoro.
   - Ways to close the gap: schema mode, a faster model for turns, smarter end-of-turn detection, and showing honest activity states. The target stays as written until M0 has 20 or more samples per configuration.
4. The model picker stays the learner's choice. A later UI hint could mark which models answer fastest in conversation, based on measured data only.
