# Phase 2 report: scientific embedding and retrieval foundation

> **Regraded on 2026-12-23.** The scores below come from grades that have since been
> replaced. See section 8 of [evaluation.md](evaluation.md).

**Status: COMPLETE. Retrieval-quality gate PASSED (2026-08-30).**

The gate was held open until retrieval quality was measured against human
relevance judgments rather than asserted. It is now measured over six of the
twelve benchmark queries, all judged to full depth, and closed on that
evidence. The remaining six queries are deliberately **held out** as later
validation evidence and must not be judged to settle a present argument -
a holdout that has been peeked at is no longer a holdout.

Phase 2 was asked to answer one question before any interface gets built: *can
this system surface scientifically relevant papers from its corpus?* This report
says what was built, what was measured, what the measurements contradict, and —
importantly — what is still unknown.

No frontend, no authentication, no LLM summarisation and no per-user
recommendation tables were built. None were started.

---

## 1. What exists now

```
paper ─┬─▶ SPECTER2 (proximity adapter) ─▶ halfvec(768) in pgvector ─┐
       │                                                             ├─▶ hybrid
       └─▶ tsvector (title A, keywords B, abstract C) ───────────────┘    (RRF)
                                                                           │
research interest ─▶ SPECTER2 (ad-hoc query adapter) ──────────────────────┘
```

| Area | Module | What it does |
|---|---|---|
| Embedding input | `embeddings/text.py` | Deterministic, versioned text construction |
| Backends | `embeddings/specter2.py`, `hashing.py` | Real model; deterministic torch-free stand-in |
| Persistence | `embeddings/service.py` | Idempotent, resumable, crash-isolated |
| Jobs | `embeddings/jobs.py`, `workers/embed.py` | SKIP LOCKED queue, three-transaction worker |
| ANN | `embeddings/index.py` | HNSW, buildable on demand, not shipped |
| Lexical | `retrieval/lexical.py` | Weighted tsvector, strict then relaxed |
| Semantic | `retrieval/semantic.py` | Exact pgvector cosine |
| Hybrid | `retrieval/hybrid.py` | RRF and normalised weighted sum |
| Filters | `retrieval/filters.py` | Applied in SQL before ranking |
| Evaluation | `eval/` | Pooled benchmark, judgments, IR metrics |
| Labelling | `workers/label.py` | Interactive grading, saves after every answer |

Schema: migration `0002` adds `paper_embedding` (`halfvec(768)`, primary key
`(paper_id, model_key)`) and `paper.search_tsv` as a stored generated column.

Detail lives in [embeddings.md](embeddings.md), [retrieval.md](retrieval.md),
[evaluation.md](evaluation.md) and [performance.md](performance.md); decisions
in [ADR 0006](adr/0006-specter2-asymmetric-adapters.md) and
[ADR 0007](adr/0007-halfvec-and-exact-search-first.md).

---

## 2. Decisions that were not obvious

### SPECTER2 is two models, not one

Phase 0 chose "SPECTER2". Implementing it revealed the choice was
underspecified: SPECTER2 is a shared encoder plus task adapters, and the
proximity adapter (paper → related papers) is not the ad-hoc query adapter
(short query → papers). Academious queries are research-interest descriptions,
so **documents use proximity and queries use ad-hoc query**, over one shared set
of base weights. Encoding a query with the document adapter would have been a
silent mistake producing plausible-looking results.

### The lexical baseline had to be defended from itself

`websearch_to_tsquery` requires every term. *"public health diabetes risk
prediction"* as a conjunction matches almost nothing — so the naive baseline
would have returned zero results on exactly the multi-concept queries semantic
search is supposed to win, and the comparison would have been rigged in favour
of the thing being evaluated.

Lexical search therefore runs strict first and relaxes conjunctions to
disjunctions only when strict finds nothing, skipping the relaxation when a
negation would be inverted by it. `result.detail["query_mode"]` records which
pass answered.

### Keywords could not be indexed without a helper function

PostgreSQL marks `array_to_string()` STABLE, so a generated column cannot call
it; `keywords::text` and `to_jsonb(keywords)::text` fail for the same reason.
The fix is a one-line IMMUTABLE SQL wrapper, sound because `text[]` with a
constant separator genuinely is immutable. Without it, keywords would have been
silently absent from the lexical index. Topic labels needed no such workaround —
`jsonb_path_query_array(...)::text` is already immutable.

### Retracted papers are excluded by default

A retracted paper is not low quality; the literature has withdrawn the claim.
Ranking it beside standing work presents a repudiated result as current.
Corrections and expressions of concern are different — those papers stand with a
caveat, so they are returned and their status travels with every hit.

### No ANN index ships

See §4. This was a measurement, not a preference.

---

## 3. What was measured

Full numbers in [performance.md](performance.md); raw output in
[phase-2-benchmark.json](phase-2-benchmark.json). Measured on a shared 4-core
i5-1155G7 laptop with ~0.4 GB RAM free, PyTorch fp32 — **not** the deployment
target, so throughput figures are a floor.

| | Measured |
|---|---|
| Embedding dimension | 768, confirmed |
| Input length | median 276 tokens, p95 409, **0.67% truncated** |
| Throughput | **1.0-1.4 papers/s** (batch 8-16; batch 32 is worse) |
| Model resident | 356 MB after load; 683 MB-1.2 GB peak during inference |
| Storage | **2,221 bytes/vector** including all overhead → 21.2 MB per 10k |
| Lexical latency | 12.5 ms |
| Semantic latency (exact) | 61.9 ms at 2,320 vectors |
| Hybrid latency | 87.1 ms |

---

## 4. Findings that changed the design

### The bottleneck was the join, not the vectors

`EXPLAIN ANALYZE` on the original semantic query: sequential scan on `paper`
17.5 ms, sequential scan on `paper_embedding` 2.5 ms. **The metadata join cost
seven times the vector arithmetic.** The query was materialising a wide `paper`
row for every candidate it scored in order to return twenty.

Retrieval was restructured into two phases — rank on ids and score, then hydrate
the surviving page. Filters still apply in phase one, so results and ordering
are unchanged and all 42 retrieval tests passed without modification. Lexical
latency fell 17.5 → 12.5 ms on an identical corpus; semantic held constant while
the vector count doubled.

This matters beyond the 5 ms: **the obvious optimisation was the wrong one.**
Reaching for an ANN index first would have optimised 2.5 ms of a 62 ms query and
declared victory.

### HNSW made queries slower

| | Exact | HNSW |
|---|---|---|
| Median per query | **61.9 ms** | 68.2 ms |
| Recall@10 vs exact | 1.000 | 1.000 |
| Index size | — | 4.76 MB (table is 5.15 MB) |

At this scale an index over the cheap part of the query cannot win, and adds
traversal overhead of its own. Recall of 1.000 is *not* evidence HNSW is safe —
at 2,320 vectors the traversal reaches nearly everything. The risk it carries at
scale is that recall degrades **silently**, and that a filter applied alongside
the index can drop relevant papers the traversal never visited.

So exact search ships, no migration creates an index, and
`academious.embeddings.index` builds one on demand when measurement justifies
it. **ESTIMATE**: the scan is linear, so ~220 ms of scan time at 100k vectors
and ~2.2 s at 1M — the decision point sits between those.

### halfvec costs almost nothing, and the caveat is real

Comparing float32 arithmetic against the same vectors rounded to float16:

| Corpus | Mean top-10 overlap | Worst query | Top-1 agreement |
|---|---|---|---|
| 1,120 vectors | 1.000 | 1.00 | 1.00 |
| 2,320 vectors | 0.992 | 0.90 | 1.00 |

Half the storage, no change to any first result. At the larger corpus one query
in twelve had a single position move inside its top ten — two papers separated
by less than the quantisation error swapping places. **That effect grows with
corpus size and should be re-checked at an order of magnitude more data**, not
assumed to stay harmless.

---

## 5. What contradicts earlier assumptions

### Embedding throughput was overestimated by roughly an order of magnitude

[cost-model.md §8](cost-model.md) estimated 20-35 papers/second and a ~3.5
minute daily delta. Measured: **1.29-1.41 papers/second**.

| | Phase 0 estimate | Phase 2 measurement |
|---|---|---|
| Runtime | ONNX Runtime, int8, batch 32 | PyTorch, fp32, batch 8-16 |
| Hardware | 4 dedicated vCPU | shared 4-core laptop under load |
| Throughput | 20-35 papers/s | **1.29-1.41 papers/s** |
| Daily delta (5,000) | ~3.5 min | **~60-65 min** |
| 6-month backfill (900,000) | ~10 h | **~194 h (8.1 days)** |

Two caveats are owed, and neither closes the gap:

* **ONNX int8 was assumed and never implemented.** Phase 2 runs stock PyTorch
  fp32. The published 2.7-3.4x int8 speedup is the largest available lever and
  remains untested.
* **The measurement hardware is not the target.** A shared 15 W laptop chip is
  not a dedicated vCPU.

Even granting both, the fp32 baseline Phase 0 assumed (8-12 papers/s at 256
tokens on 4 vCPU) is itself 6-8x above what was measured, on inputs of the
expected length. **The honest reading is that the baseline was too generous and
every figure derived from it is an upper bound.** `cost-model.md` now carries a
§8a recording this.

What survives is the *shape* of the Phase 0 recommendation, now with sharper
edges: daily embedding stays on the box (an hour of off-peak CPU, and the job is
interruptible); the backfill does not, and at 8 days a temporary high-CPU
instance stops being a convenience and becomes the plan.

### Storage was cheaper than feared, and is not the constraint

2,221 bytes per vector: **1.86 GB** for a 6-month backfill, **3.77 GB/year**
after. For comparison the `paper` table is ~11 KB/paper. **Metadata outweighs
embeddings roughly 5:1** — vectors are not what will make this system expensive.

### Abstracts change retrieval far more than expected

The corpus was embedded twice — `title[SEP]abstract` and title alone — and the
top 10 compared for every benchmark query
([phase-2-input-strategy.json](phase-2-input-strategy.json)):

| | |
|---|---|
| Mean top-10 overlap | **0.417** |
| Worst query | 0.10 (`cs-01`, `cs-04`) |
| Queries agreeing on the top result | 7 of 12 |

Fewer than half the results are shared. **These are not two settings of one
system; they are close to two different systems.** The practical consequence is
that abstract coverage is a *retrieval-quality* problem rather than a
metadata-completeness one: a paper embedded from its title alone lands somewhere
materially different in vector space. Phase 2 records `input_strategy` per row
and exposes the split on `/metrics/embeddings` precisely so this stays visible.

The comparison deliberately stops short of saying which ranking is better. That
requires judgments.

### Hybrid fusion: worse at first place, better at coverage

> **Regraded on 2026-12-23.** The scores below come from grades that have since been
> replaced. See section 8 of [evaluation.md](evaluation.md).

208 judgments over six queries — three biomedical, three computing, all judged
deeply enough that no unjudged paper sits in any method's top 10 — show semantic
retrieval ahead of lexical on aggregate P@5, MRR and NDCG@10. **Hybrid is still
behind both components on MRR** (0.639 against lexical 0.667 and semantic
0.806) and wins MRR on no individual query.

But the four-query verdict that fusion does not earn its place is **not**
supported at six. Hybrid wins NDCG@10 on 3 of 6 queries, has the best aggregate
recall@10 (0.382) and ties semantic on P@10. On `cs-06` — the query written to
be hardest for lexical search — the two components' top-20s overlap on 2 papers
and are finding *different* relevant literature; fusion collects both and
reaches P@10 0.600 against semantic's 0.300. That contradicts the earlier
reading that fusion needs consensus to help.

Both RRF mechanisms appear in every query: it recovers relevant papers one
component buried, and it demotes papers the other component alone got right.
Six queries do not identify which dominates — hybrid wins at top-20 overlaps of
12, 5 and 2, and loses at 7, 2 and 1.

The lead is also domain-shaped. Semantic beats lexical by 0.230 NDCG@10 across
the biomedical queries; across the computing queries all three methods sit
within 0.043 and lexical has the best MRR.

Nothing was retuned in response. Six queries is not a basis for choosing a
fusion constant or a default method, and doing so would be fitting noise. The
default method remains an open question, and the remaining six queries should be
aimed at settling it.

### Batch size does not monotonically help

Batch 32 was slower than batch 8 in both runs, at 1.2 GB peak RSS on a machine
with 0.4 GB free. On constrained hardware, batch size is a memory decision, not
a throughput knob.

---

## 6. Testing

| | |
|---|---|
| Tests | 255 passing |
| Coverage | 83% (`--cov=academious`) |
| Lint | `ruff check` clean |
| Types | `mypy` clean, 78 source files, `strict` |
| Migrations | `alembic upgrade head` clean from empty |

No test touches the network, and **no test downloads the model.**
`HashingBackend` is a deterministic hashed bag-of-words that produces real
vectors with meaningful similarity structure, so retrieval and ranking are
exercised end to end without torch. It is not a semantic model and nothing
asserts semantic behaviour against it.

Database tests need PostgreSQL with `pg_trgm` and `pgvector`; they skip rather
than fail when none is configured.

Coverage gaps are concentrated in CLI entry points (`workers/__main__.py`,
`harvest.py`, `search.py`, `evaluate.py`), which are thin argument-parsing over
tested code.

**Phase 1 fixes made along the way:** `mypy` reported 7 pre-existing errors in
Phase 1 modules. They are fixed — a type gate that is red is not a gate. The
changes are annotations and one `cast`; no behaviour changed.

---

## 7. Acceptance

`scripts/demo_phase2.py` walks all twelve criteria against a real PostgreSQL,
with real SPECTER2 inference. All 33 checks pass.

| # | Criterion | Result |
|---|---|---|
| 1 | Unembedded paper is detected | PASS |
| 2 | SPECTER2 embedding generated | PASS |
| 3 | Vector persisted | PASS |
| 4 | Re-running does not duplicate work | PASS — zero inference on pass two |
| 5 | Missing-abstract paper still embedded | PASS — `title_only` recorded |
| 6 | Semantic query retrieves relevant papers | PASS |
| 7 | Lexical search retrieves results | PASS — including the relaxed pass |
| 8 | Hybrid retrieval works | PASS — with per-method attribution |
| 9 | Retracted papers handled | PASS — excluded by default, retrievable on request |
| 10 | Filters work | PASS — date, preprint, OA, field |
| 11 | Evaluation tooling produces comparisons | PASS — and reports no metrics |
| 12 | Worker interruption is safe | PASS — reaped, retried, no duplicate work |

---

## 8. Limitations, stated plainly

* **Only 208 of 382 pooled papers are judged, covering 6 of 12 queries.**
  Results are in [evaluation.md](evaluation.md#8-measured-results). All six are
  fully judged at scoring depth, so the numbers are honest, but they are six
  queries and one judge. Semantic leads aggregate P@5, MRR and NDCG@10; hybrid
  leads recall and wins 3 of 6 queries on NDCG@10; lexical wins `cs-05` and has
  the best MRR across the computing half. Finishing the pool is still the
  single biggest open item and it needs human time rather than more code.
* **Twelve queries is a small benchmark.** Once judged, differences of a few
  points will be noise.
* **One judge is one opinion.** No inter-annotator agreement is measured.
* **Pooled recall is not corpus recall.** A relevant paper no method retrieved
  was never judged and is invisible.
* **The corpus is 2,455 preprints from two sources**, all with abstracts. The
  title-only path is unit-tested but has not been exercised on real sparse
  metadata at volume, because bioRxiv and arXiv both supply abstracts. OpenAlex
  would provide that data and needs an API key.
* **Latency was measured at ~2,300 vectors.** Behaviour at 100k or 1M is
  extrapolation.
* **ONNX int8 is unimplemented** and is the largest known performance lever.
* **No re-ranking, no learning-to-rank, no personalisation.** Deliberately.

---

## 9. Gate decision and what comes next

### The gate: PASS

| Criterion | Result |
|---|---|
| Retrieval quality measured against human judgments, not asserted | **Yes** — 208 judgments, 6 queries |
| Every scored query judged to the depth its metrics are reported at | **Yes** — 0 unjudged in any top 10 |
| A method that beats the lexical baseline it must justify replacing | **Yes** — semantic NDCG@10 0.490 vs 0.366 |
| Results reproducible from a committed judgment file and one command | **Yes** — `workers evaluate --depth 20` |
| No parameter fitted to the benchmark | **Yes** — no default, `k`, weight or model setting changed |

The checkpoint result, preserved:

| method | P@5 | P@10 | R@10 | MRR | NDCG@10 |
|---|---|---|---|---|---|
| lexical | 0.300 | 0.333 | 0.304 | 0.667 | 0.366 |
| **semantic** | **0.533** | **0.417** | 0.378 | **0.806** | **0.490** |
| hybrid | 0.400 | **0.417** | **0.382** | 0.639 | 0.472 |

Full per-query analysis in [evaluation.md](evaluation.md#8-measured-results).

### What the gate does not decide

The default retrieval method. Semantic leads the aggregate, but the lead is
domain-shaped (+0.230 NDCG@10 biomedical, +0.018 computing) and hybrid wins
three of the six queries. That decision needs the holdout, and it belongs to
whichever phase first exposes ranking to real users - not to a benchmark of six
queries and one judge.

### Held out, on purpose

`bio-03`, `bio-04`, `bio-06`, `cs-01`, `cs-03`, `cs-04` are pooled but unjudged.
They cover query behaviours the judged six do not: ranking under high match
density, broad-field intersections, weak lexical modifiers and recency. They are
the evidence that will confirm or overturn the interim reading, and they are
worth far more unspent than spent.

### Next phase

The roadmap's Phase 2 - **Public web: anyone can browse and search** (§13) -
which was deliberately deferred so that retrieval could be measured before an
interface was designed against it.

#### Milestone: public read API - **complete**

`GET /papers`, `GET /papers/{id}` and `GET /search`, over the retrieval service
this phase validated. Contract in [api.md](api.md); security posture, threat
model and deployment requirements in [security.md](security.md).

The API is a projection of retrieval, not a second ranker: a regression test
asserts that the ids it returns are exactly the ids the retrieval service
returned, in the same order, so the six-query benchmark remains evidence about
this endpoint. Re-running the benchmark after the milestone reproduces the
frozen checkpoint to three decimal places on every metric.

The search method is server configuration (`ACADEMIOUS_RETRIEVAL_DEFAULT_METHOD`,
default `semantic`) rather than a query parameter. That is an implementation
default backed by the aggregate, not a resolution of the open question: semantic
wins two of the six judged queries, hybrid three, lexical one. The held-out
queries are what should settle it.

Two defects were found and fixed while building it: model revisions were
unpinned (`from_pretrained` without `revision`, so the weights behind a measured
benchmark were whatever upstream `main` held that day), and query normalisation
deleted control characters instead of replacing them, welding neighbouring words
together. Both are covered by tests.

#### Milestone: public frontend — **complete**

React + TypeScript + Vite in `web/`, consuming the public API and nothing else.
Three routes — the feed, `/search?q=`, and `/papers/:id` — with the query, the
page offset and the paper all carried in the URL, so every view is linkable and
the back button works without state-restoration logic. Contract and rationale in
[frontend.md](frontend.md).

Two properties were designed against the backend rather than around it. Search
is submit-driven, never keystroke-driven, because search-as-you-type would spend
a client's entire 20-per-minute budget on prefixes nobody wanted results for;
and nothing retries a 429 or a 503 automatically, because retrying backpressure
is how a protective control becomes a retry storm. Both are asserted by test.

Result ordering is the backend's, unchanged — a test drives the whole journey
against responses captured from the running API and asserts the rendered order
matches the ranking exactly. No retrieval parameter is reachable from the
client; there is no method, model or fusion control to expose.

Three defects were found and fixed while building it, each by a test written
first: a pagination button whose accessible name computed as "Previouspage",
`role="alert"` on an element whose implicit role forbids it, and query
normalisation that deleted control characters instead of replacing them — which
welded neighbouring words together and searched "graphnetworks".

**No backend change was needed.** The API contract as shipped was sufficient for
the whole interface.

#### Remaining in this phase

Feed-by-field (which needs an OpenAlex-style taxonomy the corpus does not yet
carry), a filter UI over the filters the API already supports, prerendering for
SEO, and the PubMed / Europe PMC / Unpaywall connectors. The phase is not
complete.

**This report is a record of what Phase 2 measured, not a live task list.** From
2026-08-31 the open work above, and everything else this report defers, is
tracked in [backlog.md](backlog.md) - which is the canonical register and the
place to look for current status. In particular: the holdout queries are
[RETR-002](backlog.md#retr-002), the undecided default method is
[RETR-001](backlog.md#retr-001), the frozen fusion investigation is
[RETR-003](backlog.md#retr-003), the unimplemented ONNX int8 lever is
[RETR-005](backlog.md#retr-005), the scale caveats are
[RETR-004](backlog.md#retr-004) and [DATA-004](backlog.md#data-004), and the
connectors are [SRC-001](backlog.md#src-001) to
[SRC-004](backlog.md#src-004).

---
