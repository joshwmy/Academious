# Data Model

Eleven tables in Phase 1, plus accounts (ADR 0012) and mixes (ADR 0013). Deliberately fewer than the Phase 0 specification
proposed; the reasoning is in `phase-0-report.md` section 11.1 and ADR 0003.

## Tables

| Table | Purpose |
|---|---|
| `paper` | The canonical record. One row per distinct work. |
| `paper_identifier` | `(id_type, value)` primary key. The deduplication substrate. |
| `paper_relation` | Typed edges: `preprint_of`, `version_of`, `corrects`, `retracts`. |
| `paper_merge` | Audit of every merge. Merges are reversible. |
| `oa_location` | Every discovered legal location for a paper; one is `is_best`. |
| `venue` | Journals, conferences, preprint servers. |
| `source_record` | Immutable raw payload per `(source_key, source_id)`. Enables replay. |
| `retraction_record` | Retraction Watch notices. A paper may have several. |
| `ingestion_run` | One row per source per run. The ingestion metrics store. |
| `source_cursor` | Where each source got to, so the next run is incremental. |
| `job` | `SKIP LOCKED` work queue. |
| `mix` | One reader's mix: when it was made, the window it looked at, and what became of its email. |
| `mix_paper` | The papers in a mix, in order, with the reason for each and when it was read. |
| `mix_progress` | Where a reader's search for their next mix has got to. |
| `paper_embedding` | One vector per `(paper, model_key)`. `halfvec(768)`, plus `source_updated_at` — the paper version the vector was built from, which is what staleness is decided against. See [embeddings.md](embeddings.md). |

`paper` additionally carries `search_tsv`, a stored generated `tsvector` over
title (weight A), keywords and topic labels (B) and abstract (C). It is
generated rather than trigger-maintained so it cannot drift from its row.

`feed_date` is generated the same way: `LEAST(published_date, created_at)`,
guarded by a CASE because PostgreSQL's `LEAST` skips NULL arguments rather than
propagating them. It is what the feed orders by, so that a postdated issue does
not outrank work that is actually out; see
[migration 0005](../migrations/versions/0005_feed_date.py).

It also carries `fields text[]`: the normalised subject fields derived from
`topics` by `ingest/taxonomy.py`, which maps OpenAlex fields, arXiv archive
categories and bioRxiv/medRxiv category labels onto one 26-value vocabulary.
Unlike `search_tsv` it is maintained in Python rather than generated, because
the mapping tables are Python — the merge recomputes it whenever a source
describes a paper, and `scripts/backfill_fields.py` re-derives the whole corpus
after a mapping change. It is derived data: `topics` remains the record of what
each source said, and `fields` can be dropped and rebuilt.
[ADR 0009](adr/0009-normalised-subject-fields.md) has the reasoning, including
why MeSH descriptors are deliberately unmapped.

Absent by design: `Recommendation`, `Author`, `PaperAuthor`, `ResearchField`,
`PaperField`, `Source`, `PaperSource`, `PaperVersion`, `CitationRelationship`.

Per-reader tables hold choices and history, never vectors. An embedding does not
depend on who is asking, so it is stored once; personalisation changes *which*
vectors a reader is compared against, not how many copies exist. Every one of
these tables is removed with the account by `ON DELETE CASCADE`.

## Authors are denormalised

`paper.authors` is JSONB: `[{name, position, orcid, openalex_id, affiliations}]`.

Author name disambiguation is a research problem in its own right, and OpenAlex
already solves it upstream and exposes stable author ids. A local `Author` entity
arrives only when a feature needs one - following an author, in Phase 3 - and
then it will be keyed on the OpenAlex id rather than re-solving disambiguation.

`paper.first_author_surname` is extracted at write time purely as a
deduplication blocking key.

## Identifier normalisation

`core/ids.py` is the sole authority. Every identifier is reduced to one canonical
form before storage or comparison:

| Type | Canonical form | Example |
|---|---|---|
| `doi` | bare, lowercase | `https://doi.org/10.1038/S41564-023-01548-Y` → `10.1038/s41564-023-01548-y` |
| `pmid` | digits only | `https://pubmed.ncbi.nlm.nih.gov/38172619` → `38172619` |
| `pmcid` | `PMC` + digits | `7255293` → `PMC7255293` |
| `arxiv` | version stripped | `arXiv:1706.03762v5` → `1706.03762` |
| `openalex` | bare id, uppercase | `https://openalex.org/W4390571678` → `W4390571678` |

Every normaliser returns `None` rather than guessing. A best-effort guess would
create false merges, which are much worse than misses.

arXiv version suffixes are dropped deliberately: v1 and v3 of a preprint are the
same paper for discovery purposes.

## Title normalisation

`core/text.normalise_title` produces the fuzzy-match key: HTML entities and tags
removed, LaTeX commands stripped, editorial prefixes such as `RETRACTED:`
removed, accents folded, case folded, everything non-alphanumeric collapsed to
single spaces.

**Stopwords are not removed**, a deliberate deviation from the Phase 0 sketch.
Scientific titles are short, and dropping `of`/`the`/`in` measurably degrades
trigram similarity on exactly the short titles where deduplication is hardest.

## Deduplication

```
1. IDENTIFIER MATCH                      (exact; the large majority of records)
   normalise every identifier, look up paper_identifier
   several papers matched, none conflicting  -> merge them
   several papers matched, DOIs conflict     -> keep separate, log the conflict

2. FUZZY MATCH                           (only when step 1 finds nothing)
   block:   first_author_surname AND published_year +/- 1
            AND title_norm % title_norm            (pg_trgm GIN index)
   confirm: similarity(title_norm) >= 0.92
            AND author-surname Jaccard >= 0.50
            AND no conflicting DOIs
   titles shorter than 12 characters never fuzzy-match

3. PREPRINT LINKAGE                      (relates, never merges)

4. AUDIT
   every merge writes paper_merge(winner, loser, rule, confidence, details)
```

Thresholds are configurable (`dedup_*` settings) and deliberately conservative.
A missed merge shows a duplicate, which is untidy. A wrong merge destroys a
distinct paper and is very hard to notice afterwards.

### Why conflicting DOIs are decisive

Two distinct DOIs mean two distinct records, always. This is what keeps a
preprint and its published version apart even when a source links them through a
shared arXiv id or a near-identical title.

That case is not hypothetical. Verified against live OpenAlex data: the bioRxiv
preprint `10.1101/2022.09.11.507474` ("A new route for integron cassette
dissemination among bacterial genomes", work `W4296130942`) and its published
version `10.1038/s41564-023-01548-y` ("Integron cassettes integrate into
bacterial genomes via widespread non-classical attG sites", work `W4390571678`)
are separate OpenAlex works **with different titles**. No title matching would
ever link them, and no identifier is shared. Only the bioRxiv publication map
connects them.

## Corpus admission

Two independent gates, both applied once in the pipeline rather than per
connector:

* **Work type** - `ingest/scope.py`. Research literature is admitted; reference
  works and non-substantive records are not.
* **Venue** - `ingest/repositories.py`. A deposit in a general-purpose
  repository (Zenodo, figshare, OSF) may enrich a paper the corpus already
  holds, but may not found one. Sources that vouch for their own contents -
  arXiv, bioRxiv, Europe PMC, PubMed - are exempt whatever DOI a record
  carries.

## Work types

`paper.work_type` holds a value from `ingest.scope.WorkType`, a controlled
vocabulary shared by every source and following OpenAlex's (that is, Crossref's)
`type` field. It is not free text: connectors map their upstream vocabularies
onto it, and corpus admission is decided from it - see
[ingestion.md](ingestion.md#what-the-corpus-admits). A record whose type cannot
be mapped stores `NULL` and is admitted.

## Field precedence on merge

Declared as data in `ingest/merge.py`, not as branches:

| Field | Precedence |
|---|---|
| Abstract | PubMed > Europe PMC > OpenAlex > bioRxiv > arXiv; ties break toward the longer text |
| Title | OpenAlex > PubMed > Europe PMC > bioRxiv > arXiv |
| Venue | OpenAlex > Europe PMC > PubMed > bioRxiv > arXiv |
| Topics | OpenAlex > PubMed = Europe PMC > bioRxiv > arXiv |
| Citation count | OpenAlex only - it is the only source that computes them globally |
| `first_seen_online` | Earliest across all sources |
| Dates | Cleared before merge if more than a year ahead of ingestion (`ingest/dates.py`) |
| `is_peer_reviewed` | Sticky: true once **any** source reports it |
| `is_preprint` | Cleared once a peer-reviewed version is known |
| `oa_status` | Only improves: `unknown < closed < bronze < green < hybrid < gold < diamond` |
| Topics, keywords | Union, keyed by `(scheme, id)`, so arXiv categories and OpenAlex topics coexist |
| `fields` | Derived from the merged topics on every pass, never merged directly |

## Retraction status

`retraction_status` is resolved by **severity across all notices** for a paper,
never last-write-wins:

```
retracted (3) > concern (2) > corrected (1) > none (0)
```

Verified against the live dataset: `10.1016/s0140-6736(20)31180-6` carries three
notices - a correction, an expression of concern, and a retraction - and must
resolve to `retracted`.

## Indexes that matter

| Index | Why |
|---|---|
| `ix_paper_title_norm_trgm` (GIN, `gin_trgm_ops`) | Fuzzy dedup blocking; without it every candidate is a sequential scan |
| `ix_paper_dedup_block` (`first_author_surname`, `published_year`) | Narrows the fuzzy candidate set before similarity runs |
| `pk_paper_identifier` (`id_type`, `value`) | The exact-match dedup path |
| `uq_source_record_source_id` | Idempotency: one stored record per source id |
| `ix_job_claim` (`status`, `priority`, `run_after`) | `SKIP LOCKED` claim query |
| `ix_paper_search_tsv` (GIN) | Lexical retrieval; without it every query is a sequential scan |
| `ix_paper_embedding_model_paper` (`model_key`, `paper_id`) | The anti-join that finds papers still needing an embedding |
| `ix_paper_feed_date` (`feed_date DESC NULLS LAST, id DESC`) | The feed's ordering, tiebreak included, so paging is one index scan |
| `ix_paper_fields` (GIN) | `fields && ARRAY[…]` for the subject-field filter; without it every filtered feed scans the table |

There is deliberately **no ANN index** on `paper_embedding.embedding`. See
[ADR 0007](adr/0007-halfvec-and-exact-search-first.md).
