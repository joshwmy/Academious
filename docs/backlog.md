# Backlog — deferred and open engineering work

This file is the **canonical register of work that is known, deliberate and not
done**. If something is deferred, it is written down here; if it is not written
down here, it is not deferred, it is forgotten.

It is not a roadmap. The roadmap is the intended *sequence* of product phases
and lives in [phase-0-report.md §13](phase-0-report.md#13-phased-implementation-plan).
What the product is *for* — and which layers of it exist today versus remain
direction — is [product.md](product.md).
This file is the *open engineering work* that sits alongside that sequence —
things measured and postponed, blocked on infrastructure, or consciously scoped
out. Items point at a target phase; they do not restate it.

It is also not a project-management system. There are no assignees, no estimates
and no priorities beyond status and dependency. The purpose is **durable
engineering memory across sessions**.

---

## 1. How to use this file

| When you… | Do this |
|---|---|
| Defer something | Add an item, or update the existing one. Never leave it only in a phase report |
| Start something | Set status `IN PROGRESS` |
| Finish something | Set status `DONE`, cite the commit or ADR — do not delete the entry |
| Decide never to do it | Set status `WONTFIX` and record why |
| Find a duplicate | Merge into the lower-numbered ID and note the merge. Do not create variants |
| Find a blocker | Set status `BLOCKED` and name the blocking ID under *Depends on* |
| Hit a real defect in work you are shipping | **Fix it.** The backlog is for deferrable work, not for parking correctness, security, migration-safety or API-contract bugs that affect the milestone in hand |

History is kept. A `DONE` or `WONTFIX` entry stays in the file, because the
useful information is usually *why* something was closed, not that it was.

Anything large enough to need argument gets an [ADR](adr/) or its own document,
and the backlog entry links to it rather than absorbing it.

Every implementation report from 2026-08-31 onward carries a **Backlog changes**
section (added / updated / closed / new blockers) and a **Deferred
intentionally** section. That is a standing discipline, not a per-milestone
request.

### IDs

Stable, never reused, referenceable from commits and docs.

| Prefix | Area |
|---|---|
| `DEPLOY-` | Deployment, hosting, DNS, CI/CD, backups |
| `SEC-` | Security and operations |
| `RETR-` | Retrieval quality, evaluation, ranking performance |
| `DATA-` | Embeddings, data model, corpus and migration debt |
| `SRC-` | Sources, connectors, ingestion coverage |
| `WEB-` | Frontend |
| `PROD-` | Product-level decisions and future-feature risk |

### Status values

`DEFERRED` · `BLOCKED` · `READY` · `IN PROGRESS` · `DONE` · `WONTFIX`

`READY` means nothing blocks it and it could be picked up next. `DEFERRED` means
it could be started but deliberately is not.

---

## 2. Index

| ID | Item | Status | Target |
|---|---|---|---|
| [DEPLOY-001](#deploy-001) | Move the backend to the approved VPS topology | DONE | — |
| [DEPLOY-002](#deploy-002) | Stable API hostname, DNS and TLS | DONE | — |
| [DEPLOY-003](#deploy-003) | Remove backend-only environment variables from the Vercel project | READY | Next infra pass |
| [DEPLOY-004](#deploy-004) | Cut CORS and allowed hosts over to the permanent origin | DONE | — |
| [DEPLOY-005](#deploy-005) | Decide the production frontend domain | DEFERRED | Pre-launch |
| [DEPLOY-006](#deploy-006) | Encrypted off-machine backups and a restore drill | BLOCKED | Phase 6 exit criterion |
| [DEPLOY-007](#deploy-007) | CI/CD pipeline | DEFERRED | Phase 6 |
| [SEC-001](#sec-001) | Rate limiter is process-local | DEFERRED | Before a second API process |
| [SEC-002](#sec-002) | SPECTER2 concurrency gate is process-local | DEFERRED | Before a second API process |
| [SEC-003](#sec-003) | Restrict `/metrics/*` and `/health/db` at the proxy | DONE | — |
| [SEC-004](#sec-004) | Proxy trust configuration in production | IN PROGRESS | Verify client attribution |
| [SEC-005](#sec-005) | Transport limits: TLS, HSTS, request size, timeouts | DONE | — |
| [SEC-006](#sec-006) | Vercel preview origins are not allowed by production CORS | WONTFIX | — |
| [SEC-007](#sec-007) | Prompt-injection and tool-use threat model for a generative layer | DEFERRED | Before Phase 5 code |
| [SEC-008](#sec-008) | No per-caller quota without accounts | DEFERRED | Phase 3 |
| [SEC-009](#sec-009) | Query text is not logged; logging it is a privacy decision | DEFERRED | Whenever analytics is proposed |
| [SEC-010](#sec-010) | `transformers` 4.x advisories, unreachable but pinned | DEFERRED | When `adapters` supports 5.x |
| [SEC-011](#sec-011) | No automated secret scanning | DEFERRED | With DEPLOY-007 |
| [SEC-012](#sec-012) | OpenAlex API key was written to the logs by httpx | DONE | — |
| [RETR-001](#retr-001) | The default retrieval method is provisional | DEFERRED | First phase exposing ranking to users |
| [RETR-002](#retr-002) | Six benchmark queries held out, unjudged | DEFERRED | See trigger |
| [RETR-003](#retr-003) | Hybrid/RRF investigation is frozen | DEFERRED | With RETR-002 |
| [RETR-004](#retr-004) | Retrieval measured at ~2.5k papers only | DEFERRED | At 10x corpus |
| [RETR-005](#retr-005) | ONNX int8 inference unimplemented | DEFERRED | When a backfill is scheduled |
| [RETR-006](#retr-006) | Personalisation exists; learned ranking remains | IN PROGRESS | Judge profiles; then ingest interactions |
| [RETR-008](#retr-008) | No interest suggestions while a reader types | READY | Needs a topic table |
| [RETR-009](#retr-009) | Profile creation unmeasured against the real corpus | DONE | — |
| [DATA-001](#data-001) | `specter2-benchmark@v1` ablation vectors remain in the database | DEFERRED | Storage or maintenance pressure |
| [DATA-002](#data-002) | No normalised subject taxonomy | DONE | — |
| [DATA-003](#data-003) | Title-only embedding path unexercised at volume | BLOCKED | With SRC-004 |
| [DATA-004](#data-004) | `halfvec` quantisation effect not re-checked at scale | DEFERRED | At 10x corpus |
| [DATA-005](#data-005) | Cost model still rests on estimated ingestion volumes | DEFERRED | After a week of real harvesting |
| [DATA-006](#data-006) | MeSH-classified papers are reachable by no field | WONTFIX | Measured: 12 papers |
| [DATA-007](#data-007) | 29,728 papers carry no topics — all Europe PMC | CLOSED | Ceiling: 73.8% coverage |
| [DATA-008](#data-008) | Zenodo versions arrive as separate papers | READY | With feed-duplication work |
| [DATA-009](#data-009) | 607 papers claimed a future publication date | DONE | — |
| [DATA-010](#data-010) | The feed ranked papers by the date they claimed | DONE | — |
| [DATA-011](#data-011) | Every non-Latin title normalised to the empty string | DONE | — |
| [DATA-012](#data-012) | Zenodo carries automated deposits the policy has no rule for | DONE | — |
| [SRC-001](#src-001) | PubMed connector | DEFERRED | Phase 2 remainder |
| [SRC-002](#src-002) | Europe PMC connector | DONE | — |
| [SRC-003](#src-003) | Unpaywall fallback | DEFERRED | Phase 2 remainder |
| [SRC-004](#src-004) | OpenAlex harvesting into the live corpus | READY | Phase 2 remainder |
| [SRC-005](#src-005) | Corpus-admission policy for tertiary literature | DONE | — |
| [SRC-006](#src-006) | Europe PMC harvest is scheduled but unmeasured at volume | IN PROGRESS | After a week of runs |
| [SRC-007](#src-007) | OpenAlex incremental harvesting needs a paid plan | ACCEPTED | If a plan is ever bought |
| [WEB-001](#web-001) | Visual design is a baseline, not a finished appearance | DEFERRED | Dedicated design pass |
| [WEB-012](#web-012) | Retraction Watch attribution is owed and not given | DONE | — |
| [WEB-002](#web-002) | Filter UI over the filters `/papers` supports | DONE | — |
| [WEB-003](#web-003) | Feed by field | DONE | — |
| [WEB-004](#web-004) | SEO and prerendering | DEFERRED | Phase 6 |
| [WEB-005](#web-005) | Offset pagination only | DEFERRED | When deep offsets hurt |
| [WEB-006](#web-006) | Search result count fixed at 20 | DEFERRED | With the design pass |
| [WEB-007](#web-007) | Colour contrast verified by hand, not in a browser | DEFERRED | With the design pass |
| [WEB-008](#web-008) | No analytics | WONTFIX | — |
| [WEB-009](#web-009) | Personalisation is device-local; no accounts or sync | IN PROGRESS | Account-backed phase |
| [WEB-010](#web-010) | `/search` accepts no filters, so filtering stops at the feed | DONE | — |
| [WEB-011](#web-011) | Europe PMC is not offered in the frontend source filter | DONE | — |
| [PROD-001](#prod-001) | A generative explanation layer changes the threat model | DEFERRED | Phase 5 |
| [PROD-002](#prod-002) | Accounts turn query logs and interest profiles into privacy assets | DEFERRED | Phase 3 |
| [PROD-003](#prod-003) | The code has no licence, so it is all rights reserved | DONE | — |
| [PROD-004](#prod-004) | Abstracts stored and re-served with no established basis | DEFERRED | Before any public announcement |
| [PROD-005](#prod-005) | Frontend dependencies are not licence-inventoried | DEFERRED | With PROD-003 |

---

## 3. Deployment and infrastructure

### DEPLOY-001

**Move the backend to the approved VPS topology.** — `DONE`

The production-testing topology today is:

```
Vercel (static frontend)
  -> Cloudflare quick tunnel        (ephemeral hostname, no stable DNS)
     -> this development PC
        -> Caddy
           -> FastAPI / PostgreSQL / SPECTER2
```

The permanent target is unchanged from the Phase 0 decision: a single VPS
running Docker Compose behind Caddy — see [deployment.md](deployment.md). The
provider is netcup rather than Hetzner, which is a purchasing fact and not an
architectural one; [deployment.md](deployment.md) records why.

* **Why deferred** — the tunnel exercises the whole stack end to end from a real
  browser making a real cross-origin request, which is what the frontend
  milestone needed. Standing up a VPS buys no product capability and costs a day
  better spent on user-facing work.
* **Risk/impact** — **the backend is up only while this PC is.** No uptime
  guarantee, no restart policy, and the tunnel hostname is ephemeral: it changes
  whenever the tunnel restarts, and the Vercel frontend is built against
  whichever hostname was current at build time, so a restart breaks the deployed
  site until it is rebuilt. This topology must not be described to anyone as
  production.
* **Resolution (2026-09-01)** — the backend runs on a netcup VPS: Debian 13
  minimal, key-only SSH, ufw, Docker Compose behind Caddy with a Let's Encrypt
  certificate on `api.academious.org`. Migrations `0001`-`0003` applied and the
  corpus is 33,169 papers (arXiv 8,813, bioRxiv/medRxiv 1,946, Europe PMC
  22,410). The Cloudflare tunnel is retired.
* **Found on the way** — three things the plan did not anticipate, each fixed
  and each recorded where it belongs: the worker auto-started on `up` and
  harvested into an unmigrated database; `httpx` logged the OpenAlex key at INFO
  (SEC-012); and the image installed no model stack, so it could ingest a corpus
  but not embed or answer a search.
* **Still open** — the Vercel build still names the tunnel hostname (DEPLOY-002
  follow-through) and nothing is backed up (DEPLOY-006). The schedule from
  [`deploy/crontab`](../deploy/crontab) is installed and running.
* **Trigger to revisit** — before any public announcement, any real user, or
  anything that needs the API to answer while the developer is asleep.
* **Depends on** — nothing. Blocks DEPLOY-002, DEPLOY-004, DEPLOY-006, SEC-003,
  SEC-004, SEC-005, and the sustained harvesting behind SRC-004 and DATA-005.
* **Source** — [deployment.md](deployment.md),
  [phase-0-report.md §16](phase-0-report.md#16-decisions-taken-2026-08-28)
  decision 5.

### DEPLOY-002

**Stable API hostname, DNS and TLS.** — `DONE`

The API should answer on a permanent name — `api.<domain>` — with its own DNS
record and TLS terminated at Caddy, replacing the Cloudflare quick-tunnel
hostname the Vercel build currently points at.

* **Why deferred** — a stable name is only meaningful once the thing behind it is
  stable, which is DEPLOY-001.
* **Resolution (2026-09-01)** — `api.academious.org` resolves to the VPS over
  both A and AAAA at Porkbun, and Caddy holds a Let's Encrypt certificate
  obtained via tls-alpn-01. A stale Vercel A record on the same name had to be
  removed first: two A records mean round-robin, so half of ACME's validation
  traffic would have reached the wrong host, against a limit of five issuance
  failures per hour.
* **Follow-through** — the hostname is stable but unused. `VITE_API_BASE_URL` in
  the Vercel project still names the tunnel, so the deployed frontend calls a
  backend that no longer answers until it is changed and rebuilt.
* **Risk/impact** — until then every tunnel restart is a frontend rebuild, and no
  external party can be given a durable link to the API.
* **Trigger to revisit** — with DEPLOY-001.
* **Depends on** — DEPLOY-001, DEPLOY-005.

### DEPLOY-003

**Remove backend-only environment variables from the Vercel project.** — `READY`

The Vercel project retains environment variables and secrets from an abandoned
attempt to deploy the backend there — database configuration, the OpenAlex API
key, and other server-only values. Vercel now builds only the Vite frontend in
`web/`.

* **Why deferred** — not exposed, so not urgent: only `VITE_*` variables are
  inlined into the bundle, and none of these are. Removing them is cleanup, and
  this pass was scoped to feature work.
* **Risk/impact** — a credential stored where it is not needed has a larger blast
  radius than it should. Anyone with project access can read it, and a future
  misconfiguration that prefixed one with `VITE_` would publish it in a public
  bundle. The OpenAlex key should be **rotated** unless it can be established
  that it was never exposed.
* **What to do** — delete every backend-only variable from the Vercel project;
  rotate the OpenAlex credential if warranted; verify the only remaining value is
  `VITE_API_BASE_URL`.
* **Trigger to revisit** — the next infrastructure pass, or immediately if
  project access changes hands.
* **Note** — deliberately not folded into a feature milestone. Destructive
  changes to a live deployment's configuration are their own change with their
  own verification.

### DEPLOY-004

**Cut CORS and allowed hosts over to the permanent origin.** — `DONE`

`ACADEMIOUS_CORS_ALLOWED_ORIGINS` is `https://academious.org` and
`ACADEMIOUS_ALLOWED_HOSTS` is `api.academious.org`. The tunnel values are gone
rather than left alongside, so there is no stale trusted origin.

* **Verified (2026-09-01)** — a request carrying `Origin: https://academious.org`
  comes back with a matching `access-control-allow-origin`, and the deployed
  frontend loads its feed from `api.academious.org`. Checked against the running
  host, because the failure mode is a browser silently discarding a response the
  server was happy to send.
* **Note** — `ACADEMIOUS_ALLOWED_HOSTS` also means a request addressed to
  `127.0.0.1` is refused with `Invalid host header`. That is correct behaviour
  and it makes the documented way of reading the restricted ops endpoints from
  the box need an explicit `Host` header; deployment.md now says so.
* **Risk/impact** — a stale allowed origin is a permanently trusted origin that
  somebody else may later be able to claim.
* **Depends on** — DEPLOY-001, DEPLOY-002, DEPLOY-005.
* **Source** — [security.md §6](security.md#6-transport-headers-cors-and-hosts).

### DEPLOY-005

**Decide the production frontend domain.** — `DEFERRED`

Whether the frontend keeps its Vercel-assigned hostname or moves to a custom
domain, and whether the API then lives on a subdomain of that domain.

* **Why deferred** — a naming decision with no engineering content until there is
  something to announce.
* **Risk/impact** — low in itself, but it is an input to DEPLOY-002 and
  DEPLOY-004, and changing it later invalidates every shared link and every
  canonical URL WEB-004 would emit.
* **Trigger to revisit** — before DEPLOY-002, and before WEB-004.

### DEPLOY-006

**Encrypted off-machine backups and a restore drill.** — `BLOCKED`

pgBackRest or wal-g, encrypted with age before leaving the host, to B2 or R2,
7/4/12 retention, staleness alerting, and a quarterly restore drill.

* **Why deferred** — there is no user data yet and the corpus is re-derivable
  from the sources. The obligation attaches to real data, not to a development
  database.
* **Risk/impact** — a Phase 0 design obligation and a **Phase 6 exit criterion**.
  It must be in place *before* real user data exists, not after. Even with
  nothing irreplaceable lost, re-harvesting a full corpus costs days of
  rate-limited requests.
* **Trigger to revisit** — with DEPLOY-001, and unconditionally before accounts.
* **Depends on** — DEPLOY-001.
* **Source** — [deployment.md](deployment.md#backups-encrypted-and-off-machine).

### DEPLOY-007

**CI/CD pipeline.** — `DEFERRED`

GitHub Actions building the image to GHCR, `docker compose pull && up -d` over
SSH, migrations as a separate step before the new image serves. There is no
`.github/` directory today; every gate runs locally.

* **Why deferred** — nothing to deploy to (DEPLOY-001), and one developer running
  the same gates locally gets most of the value.
* **Risk/impact** — gates depend on discipline rather than enforcement; nothing
  prevents a commit that was never linted or typechecked.
* **Depends on** — DEPLOY-001.

---

## 4. Security and operations

These are recorded because they are **deployment-dependent**, not because the
application is missing a control. The distinction is kept explicit below.
Controls already implemented and tested — rate limiting, the concurrency gate,
response allowlisting, security headers, CORS and host validation, hostile-input
handling, model revision pinning — are documented in [security.md](security.md)
and are **not** listed here.

### SEC-001

**The rate limiter is process-local.** — `DEFERRED`

* **Status of the control** — *implemented, and correct for the approved
  deployment*, which is one FastAPI process. Not a gap today.
* **Why deferred** — introducing Redis for a single-instance deployment adds a
  stateful dependency and an availability risk of its own, to solve a problem
  that does not exist yet.
* **Risk/impact** — the moment a second worker or replica exists, *n* processes
  means *n* independent budgets and an effective limit of *n* times the
  configured number. Counters are also lost on restart, which resets every
  window.
* **Trigger to revisit** — **before** running more than one API process. This is
  a precondition of horizontal scaling, not a follow-up to it.
* **Migration path** — `slowapi` `storage_uri` to `redis://…`, and nothing else.
* **Source** — [security.md §3](security.md#3-rate-limiting).

### SEC-002

**The SPECTER2 concurrency gate is process-local.** — `DEFERRED`

Search holds a two-slot semaphore so concurrent query encoding cannot exhaust the
box. Same shape as SEC-001: with *n* processes the real concurrency is 2*n*, and
the memory ceiling it protects is per-machine, not per-process.

* **Trigger to revisit** — with SEC-001, before a second API process.
* **Source** — [security.md §5](security.md#5-concurrency).

### SEC-003

**Restrict `/metrics/*` and `/health/db` at the reverse proxy.** — `BLOCKED`

`/metrics/embeddings` names the active embedding profile and every model key that
exists and reports queue depth; `/metrics/ingestion` reports source health and
error counts; `/health/db` reveals corpus size.

* **Status of the control** — the application deliberately has **no**
  authentication to enforce this with; a proxy rule is the intended mechanism.
  The routes are tagged `ops` in the OpenAPI document precisely so a proxy rule
  can find them, and a test asserts the tagging stays accurate.
* **Risk/impact** — useful reconnaissance if left open.
* **Depends on** — DEPLOY-001.
* **Source** — [security.md §9](security.md#9-operational-endpoints).

### SEC-004

**Proxy trust configuration in production.** — `BLOCKED`

Behind Caddy: `ACADEMIOUS_TRUSTED_PROXY_COUNT=1`, uvicorn run with
`--proxy-headers` and `--forwarded-allow-ips` set to the proxy address.

* **Risk/impact** — leaving the count at 0 makes every request appear to come
  from the proxy, so all clients share one bucket and the limiter throttles the
  whole world at once. Setting it too high lets a client spoof `X-Forwarded-For`
  and mint itself a fresh budget.
* **Depends on** — DEPLOY-001.

### SEC-005

**Transport limits belong to the deployment layer.** — `BLOCKED`

TLS termination and HSTS, request and URL size caps, and connection/read timeouts
are Caddy's by design: the application cannot see whether TLS terminated in front
of it and so cannot honestly assert HSTS, and oversized requests should be
dropped before application parsing.

* **Depends on** — DEPLOY-001.
* **Source** — [security.md §6](security.md#6-transport-headers-cors-and-hosts).

### SEC-006

**Vercel preview origins are not allowed by production CORS.** — `WONTFIX`

Preview deployments get a fresh, unpredictable origin per build. Allowing them
would mean either a wildcard or an origin pattern that anybody's preview could
satisfy.

* **Why not** — a decision, not an omission. Preview builds are exercised against
  a local API; the production API answers the production origin only.
* **Reopen only if** — preview builds must be tested against production data, in
  which case the answer is a separate, explicitly named staging origin, never a
  pattern.

### SEC-007

**A generative layer needs its own threat model.** — `DEFERRED`

An answer or explanation layer would make prompt injection (OWASP LLM01)
immediately applicable, and would make paper abstracts — attacker-influenced
content, since anyone can post a preprint — part of the prompt.

* **Status** — *future-feature risk*, not a present gap. Nothing generative exists
  in the codebase.
* **Design already in place** — the API boundary is built so such a layer is a new
  endpoint with its own limits, not a flag on `/search`.
* **Trigger to revisit** — before the first line of Phase 5 code, not after it.
* **Gates** — PROD-001.
* **Source** — [security.md §12](security.md#future-feature-risks),
  [phase-0-report.md §3.5](phase-0-report.md#35-prompt-injection-defence).

### SEC-008

**No authentication means no per-caller quota.** — `DEFERRED`

Limits are per client address. A distributed scraper across many addresses is
bounded only by aggregate concurrency.

* **Status** — accepted for a public, unauthenticated read API over CC0-derived
  metadata. Accounts (Phase 3) bring real per-user quotas, and with them OWASP
  API1/API2/API3 in their real forms.

### SEC-009

**Query text is not logged.** — `DEFERRED`

Search logs record query *length*. Logging full queries would be a deliberate
privacy decision — one to take and document, not to arrive at by accident while
adding analytics.

* **Trigger to revisit** — the first time anyone proposes query analytics.
* **Related** — WEB-008, PROD-002.

### SEC-010

**`transformers` 4.x advisories: unreachable, and pinned there.** — `DEFERRED`

Five `pip-audit` findings, all in `transformers 4.57.6`, all requiring a model
loaded from an attacker-controlled source — a precondition that pinned model
constants and pinned revisions remove. Fix versions are 5.x, and `adapters` (the
SPECTER2 adapter stack) requires 4.x.

* **Trigger to revisit** — when `adapters` supports `transformers` 5.x. Upgrade
  both together and **re-run the six-query benchmark before accepting the
  result**: an encoder change invalidates the measurement the retrieval gate was
  passed on.
* **Source** — [security.md §11](security.md#11-security-tooling-and-findings).

### SEC-011

**No automated secret scanning.** — `DEFERRED`

Checked by hand: no credential literals in `src`, `tests` or `migrations`; `.env`
is git-ignored; the only committed connection string is the local development
placeholder.

* **Trigger to revisit** — with DEPLOY-007. A scanner belongs in CI.

### SEC-012

**OpenAlex API key was written to the logs by httpx.** — `DONE`

`httpx` logs every request at INFO as `HTTP Request: GET <full url>`, query
string included. The OpenAlex client passes its key as the `api_key` query
parameter, so at `ACADEMIOUS_LOG_LEVEL=INFO` - the default, and what the VPS
runs - every harvest wrote the credential to stdout, and from there to the
container log.

Found on the first production harvest, 2026-09-01. Nothing in `academious` logs
a URL with its query string, so this was the only escape path.

* **Resolution** — `configure_logging` pins the `httpx` and `httpcore` loggers to
  WARNING explicitly, rather than letting them inherit the application level, so
  raising `ACADEMIOUS_LOG_LEVEL` for debugging cannot re-expose the key. Warnings
  still come through; a transport warning is often the only explanation for a
  stalled harvest. Covered by `tests/test_logging.py`.
* **Exposure** — the key was in container logs on the VPS and was pasted into a
  terminal session. Treated as disclosed and **rotated**. The credential is
  read-only and scoped to OpenAlex's public corpus, so the blast radius is quota
  rather than data.
* **Related** — SEC-011: an automated scanner would not have caught this, since
  the credential was never in the source. Log output is a second place secrets
  escape, and it wants its own check.

---

## 5. Retrieval

### RETR-001

**The default retrieval method is provisional.** — `DEFERRED`

`ACADEMIOUS_RETRIEVAL_DEFAULT_METHOD` defaults to `semantic` on the strength of
the aggregate over six judged queries. That is an implementation default backed
by evidence, **not** a resolution of the question.

> **Regraded on 2026-12-23.** The scores below come from grades that have since been
> replaced. See section 8 of [evaluation.md](evaluation.md).

What the evidence said, from the first 208 judgments over six queries:

* semantic is the strongest single method on aggregate P@5, MRR and NDCG@10;
* the lead is domain-shaped — +0.230 NDCG@10 across the biomedical queries,
  +0.018 across the computing queries, where lexical has the best MRR;
* hybrid wins NDCG@10 on 3 of 6 queries and leads recall@10, but sits behind both
  components on MRR and wins MRR on no individual query;
* there is **no universal winner**.

Notes:

* **Why deferred** — six queries and one judge cannot choose a default without
  fitting noise. Nothing was retuned in response to them, deliberately.
* **Risk/impact** — an *evaluation and architecture* item, not a blocker. The
  endpoint is honest about what it does; the open question is which default
  serves readers best.
* **Trigger to revisit** — the first phase that exposes ranking to real users,
  informed by RETR-002.
* **Source** — [phase-2-report.md §9](phase-2-report.md#what-the-gate-does-not-decide),
  [evaluation.md §8](evaluation.md#8-measured-results).

### RETR-002

**Six benchmark queries are held out and unjudged.** — `DEFERRED`

Preserved deliberately, and **not to be judged to settle a present argument — a
holdout that has been peeked at is no longer a holdout.**

The remaining holdout, exactly:

```
bio-03   bio-04   bio-06   cs-01   cs-03   cs-04
```

They are pooled but unjudged, and cover query behaviours the judged six do not:
ranking under high match density, broad-field intersections, weak lexical
modifiers, and recency.

* **Why deferred** — they are worth more unspent than spent. Their value is as
  confirming or overturning evidence for the interim reading, which requires that
  the interim reading be formed without them.
* **Risk/impact** — spending them casually is irreversible.
* **Trigger to revisit** — when a decision genuinely turns on them: choosing the
  production default method (RETR-001), or validating a retrieval change large
  enough that the judged six cannot be trusted to detect a regression.
* **Cost** — human judgment time, not code.

### RETR-003

**The hybrid/RRF investigation is frozen.** — `DEFERRED`

What six queries established: RRF trades first-rank accuracy for coverage. Both
of its mechanisms appear in every run — it recovers relevant papers one component
buried, *and* it demotes papers the other component alone got right. Overlap
between the components did **not** predict which mechanism dominated: hybrid wins
at top-20 overlaps of 12, 5 and 2 and loses at 7, 2 and 1.

* **Decision** — **no further parameter tuning** — not the fusion constant `k`,
  not the weights, not the candidate depth — until more evaluation evidence
  exists. Tuning against six queries fits noise and then launders it as a result.
* **Trigger to revisit** — with RETR-002.

### RETR-004

**Retrieval is measured at ~2.5k papers only.** — `DEFERRED`

Known limits of the current measurements:

* the benchmark corpus is 2,455 preprints from two sources, all with abstracts;
* **no ANN index ships.** HNSW measured *slower* than exact search at this scale
  (68.2 ms against 61.9 ms), and its risk at scale is that recall degrades
  silently while a filter applied alongside it drops papers the traversal never
  visited. `academious.embeddings.index` builds one on demand when measurement
  justifies it; no migration creates one;
* latency at 100k or 1M vectors is extrapolation — the scan is linear, so roughly
  220 ms at 100k and 2.2 s at 1M, and the decision point for an index sits
  between those;
* no re-ranking, no learning-to-rank, no personalisation (RETR-006).

Notes:

* **Trigger to revisit** — at roughly an order of magnitude more data, or when
  measured semantic latency crosses ~200 ms.
* **Source** — [phase-2-report.md §4](phase-2-report.md#hnsw-made-queries-slower),
  [ADR 0007](adr/0007-halfvec-and-exact-search-first.md).

### RETR-005

**ONNX int8 inference.** — `DONE` (2026-09-01) — implemented, measured, **not adopted**

Implemented and measured rather than left as a published estimate. The answer is
that it does not pay for itself: **1.64x, not the 2.7–3.4x the published figures
promised, and it changes the top ten on every benchmark query.**

* **Closed by** — `feat: ONNX Runtime embedding backend, measured against torch`.
* **What was built** — `embeddings/onnx_specter2.py` (a second backend behind the
  existing Protocol, no torch required at run time), `scripts/export_onnx.py`
  (trace, fuse, quantise) and `scripts/benchmark_onnx.py` (throughput, fidelity
  and retrieval agreement in one process).
* **The measurement** — 3.45 papers/s against PyTorch's 2.11 on the same texts
  in the same process; mean cosine 0.991 against the fp32 vectors; 0.875 top-10
  overlap; **0 of 12 queries kept their ordering**. Full table in
  [performance.md §9](performance.md#9-onnx-int8-measured-and-not-adopted).
* **Why that settles it** — 1.64x takes the 6-month backfill from 8.1 days to
  ~5. It still does not fit beside PostgreSQL on the box, so the temporary
  high-CPU instance is still the answer, and that instance costs ~EUR 4.
  Adopting int8 to save EUR 4 would mean re-embedding under a second `model_key`
  and re-running the Phase 2 benchmark to learn whether NDCG@10 survived.
* **What the exercise did establish** — the ONNX fp32 export reproduces PyTorch
  exactly (cosine 1.0, identical top ten on all twelve queries), which is what
  makes the int8 numbers attributable to quantisation alone; and int8 is
  resident in 349 MB against torch's 907 MB, with no torch installed at all.
* **Reopen if** — memory rather than time becomes the binding constraint on the
  deployment box, or a re-measurement on real server hardware shows a materially
  different ratio. The backend and both scripts remain in place for exactly that.
* **Source** — [performance.md §9](performance.md), [cost-model.md](cost-model.md) §8a.

### RETR-006

**Personalisation exists; learned ranking remains.** — `IN PROGRESS`
(updated 2026-10-08)

Learning-to-rank still waits for server-side, consented interaction data. The
browser now records bounded impressions and explicit recommendation feedback on
the reader's device, but those events are neither uploaded nor used to train a
model.

* **The stated dependency was half wrong, and inverting it was the decision.**
  This entry said personalised ranking needs an interest model, which needs
  accounts (WEB-009), which needs a reason to sign up. True of the *feedback
  loop*; false of everything before it. A profile can arrive in a request body
  exactly as a query string does, so the ranker is buildable and measurable with
  no personal data at all — and the privacy obligations accounts create
  (PROD-002, SEC-008, DEPLOY-006) stay deferred until there is evidence the
  ranking is worth protecting. Following the dependency literally would have
  meant building accounts before knowing whether the feed was any good.
* **Built (2026-09-05)** — `academious/personalise/`, as the multi-stage
  pipeline in [ADR 0010](adr/0010-recommendation-architecture.md):
  profile → candidates → features → ranking → diversity re-ranking → feed.
  Multi-interest with positive and negative interests and two horizons; 17
  named, bounded, individually documented features; a deterministic ranker over
  a weight table that is data; MMR re-ranking with per-interest and per-topic
  caps; a typed feedback and impression contract; and templated explanations
  from `argmax` and candidate provenance, with no LLM.
* **Deliberately not built** — collaborative, sequential and learned rankers.
  Each enters as an implementation of an interface that now exists rather than
  as a redesign: a new `CandidateSource`, or a second `Ranker` over the same
  `FeatureVector`.
* **Two things measurement caught that review did not.** A profile weight only
  decided which interest won the `argmax`, so a reader emphasising one subject
  eightfold saw *no change in their feed* — fixed by making emphasis its own
  feature rather than by inflating a cosine. And diversity re-ranking was
  O(limit × candidates × chosen), 134 ms for 400 candidates; carrying a running
  maximum forward made it 24.6 ms with identical output.
* **Served (2026-09-05)** — `academious/onboarding/` and `POST /profiles/preview`
  ([ADR 0011](adr/0011-research-profile-creation.md)). A person can now build a
  research profile with no account — broad areas, interests in their own words,
  example papers, explicit dislikes, discovery preferences — see the feed it
  produces, and correct it. The previous entry's honest gap, *nothing serves
  it*, is closed. `/papers` is deliberately unchanged.
* **Product loop wired (2026-10-08)** — the browser retains the normalised
  profile on the current device, Home calls `POST /profiles/preview`, explains
  each recommendation, and sends *More like this*, *Less like this* and *Not
  interested* through `POST /profiles/refine`. Impressions and explicit actions
  are kept in a bounded local history. A reader can edit or forget the profile;
  an anonymous reader still receives the honestly labelled latest feed.
* **Three controls were made real rather than advertised.** *Peer-reviewed only*
  needed a hard filter, because a preference expressed as a weight can be
  out-competed and the word *only* is a promise. *Exploration* needed a database
  source, because the feed capped exploration-only items and nothing was
  proposing any. *Importance on a broad area* was removed, because a field
  interest matches nothing semantically and the level would have been wired to
  nothing.
* **A cold-start profile could not previously be encoded.** `EncodedProfile`
  demanded a positive *semantic* interest, so rec-06 — the reader who only
  ticked boxes, and the exact reader onboarding must serve — could be built but
  never run through `build_feed`. Now one positive interest of any kind is
  enough.
* **Still open, and this is now the honest gap** — no benchmark profile has been
  judged, so the descriptive metrics are real and the quality metrics are
  correctly withheld ([evaluation.md](evaluation.md)). The profile-construction
  invariants that exist say a reader's choices survive into the feed; they say
  nothing about whether the feed is good.
* **Trigger** — a person judging pooled results for the six profiles, now that a
  profile can be produced by someone other than a developer. Learning-to-rank
  stays deferred until there is a consented server-side ingestion path and
  enough impressions; `personalise/feedback.py` defines the event contract
  because a click log without an exposure log cannot be debiased later.

---

### RETR-008

**No interest suggestions while a reader types.** — `READY` (2026-09-05)

Stage 2 of profile creation is a free-text box with no autocomplete, so a reader
guesses at phrasing and gets no help from the vocabulary the corpus carries.

* **Why it was not built** — the data is there but not reachable at interactive
  cost. `paper.topics` is JSONB with no index, so a containment query per
  keystroke would sequentially scan 98,000 rows. `paper.fields` *is* GIN-indexed,
  but it holds only 26 values, and those are already served whole by
  `GET /fields`, which is what stage 1 uses; filtering 26 strings needs no
  endpoint.
* **What would fix it** — a `topic` table with counts, populated from
  `paper.topics` during ingestion, with a trigram index on the label. That is a
  migration and a backfill rather than an endpoint, which is why it is its own
  entry rather than part of the onboarding work.
* **Not worth an LLM.** Normalising or suggesting interest names with a model
  would add a per-keystroke dependency, a cost per profile and a source of wrong
  answers, to replace a lookup.
* **Trigger** — evidence that readers struggle to phrase interests, which needs
  readers.

---

### RETR-009

**Profile creation is unmeasured against a real corpus.** — `DONE` (2026-10-10)

Both benchmarks that touch the recommender have only been run against 20,000
synthetic vectors on a laptop. `scripts/benchmark_profile_build.py` is read-only
precisely so it can be pointed at production, and has not been.

* **What is known** — encoding dominates: 186 ms for five interests against 5 ms
  for everything else the builder does ([performance.md §11](performance.md)).
  Profile assembly is flat in the number of interests.
* **What is not** — what a preview costs over 98,000 papers with three candidate
  sources, one of which (`AdjacentInterestSource`) is a second full scan added
  this phase.
* **Trigger** — one run on the VPS. Cheap, and it should happen before any
  optimisation is argued for.
* **Resolution (2026-10-10)** — measured on the VPS against 548,824 embeddings,
  197,878 of them inside the 90-day window. A warm preview took about 3.0 s and
  the first one after a restart 14.3 s; encoding was ~110 ms once the model was
  loaded, and building the profile flat in the number of interests, as above.
  The time was candidate generation: `SemanticInterestSource` 0.6 s and
  `AdjacentInterestSource` 2.0 s. The adjacent query was the worse of the two
  because its band test repeats the GREATEST expression in WHERE as well as
  ORDER BY, so every distance was computed about three times per row.
  `InterestScan` now computes each distance once, into a MATERIALIZED CTE, and
  serves both sources from one statement with the same ordering and
  tie-break: a warm preview is ~0.8 s (`tests/test_interest_scan_db.py` pins
  the two lists, row for row, against the queries they replace). The 14 s
  cold start was model loading on the first request; production now warms the
  encoder in a background thread at startup.

---

## 6. Embeddings and data

### DATA-001

**`specter2-benchmark@v1` ablation vectors remain in the database.** — `DEFERRED`

2,320 rows from the input-strategy ablation, under a model key that is **no
longer a registered profile**. No worker can settle them, so they keep a NULL
source version indefinitely.

* **Why deferred** — retained on purpose. They are the raw evidence behind the
  title-versus-abstract comparison, and deleting evidence to tidy a table is a
  bad trade.
* **Risk/impact** — harmless to correctness; nothing reads that key. The one
  visible effect is that a stale-vector count grouped by `model_key` shows it as
  unversioned.
* **Trigger to revisit** — when storage or maintenance genuinely warrants it, or
  when a metrics view is built that cannot express the exception cleanly.
* **Source** — [embeddings.md](embeddings.md),
  [ADR 0008](adr/0008-embedding-source-versioning.md).

### DATA-002

**No normalised subject taxonomy.** — `DONE` (2026-09-02)

`SearchFilters.fields` matches `topics[].field`, an OpenAlex concept. The live
corpus is arXiv and bioRxiv only, whose topics carry `{id, label, scheme}` and no
`field` key at all — so a field filter would match nothing on every request,
which is why it is not exposed.

* **Resolution** — `ingest/taxonomy.py` maps all four source vocabularies onto
  OpenAlex's 26 fields; `paper.fields` (migration 0004, GIN-indexed) stores the
  derived result and `SearchFilters.fields` matches it as an array overlap. The
  mapping-layer question this entry named is answered in
  [ADR 0009](adr/0009-normalised-subject-fields.md).
* **What it cost to be sure the mapping is total** — the bioRxiv table was built
  from the 70 category labels actually present in the deployed corpus rather
  than from the servers' published lists, and `unmapped_topics()` reports
  anything new instead of silently classifying it as nothing.
* **What it did not solve** — MeSH, which is DATA-006.
* **Unblocked** — WEB-003, closed the same day.
* **Source** — [api.md §5](api.md#5-get-fields).

### DATA-003

**The title-only embedding path is unexercised at volume.** — `BLOCKED`

Papers with no abstract are embedded from the title alone and the fallback is
recorded on the row. The path is unit-tested but has never met real sparse
metadata in bulk, because arXiv and bioRxiv both supply abstracts.

* **Why it matters** — abstract coverage is a *retrieval-quality* problem, not a
  metadata-completeness one. The two input strategies share only 41.7% of their
  top-10 results and agree on the top result for 7 of 12 queries, so a title-only
  paper lands somewhere materially different in vector space.
* **First real exercise, 2026-09-01** — the Europe PMC harvest embedded 303
  papers and **24 fell back to title-only** because Europe PMC supplied no
  abstract for them. Small, but it is the first time the path has met sparse
  metadata outside a unit test, and it neither failed nor produced an empty
  vector.
* **Depends on** — SRC-004; live OpenAlex records frequently have no abstract.

### DATA-004

**The `halfvec` quantisation effect has not been re-checked at scale.** —
`DEFERRED`

float16 storage changed no first result at either measured corpus size, but mean
top-10 overlap fell from 1.000 at 1,120 vectors to 0.992 at 2,320 — one query in
twelve moved a single position inside its top ten.

* **Risk/impact** — the effect *grows with corpus size* and should be measured
  again rather than assumed to stay harmless.
* **Trigger to revisit** — at roughly an order of magnitude more vectors, with
  RETR-004.

### DATA-005

**The cost model still rests on estimated ingestion volumes.** — `DEFERRED`

Phase 1 contact with the live APIs already corrected one assumption by roughly
3.5x: a single arXiv OAI-PMH request for one day of `set=cs` returned 1,300
records against ~11,000/month assumed. Every figure downstream of the volume
assumption is soft.

* **Trigger to revisit** — after a week of real continuous harvesting, re-derive
  from `ingestion_run` counters rather than from estimates.
* **Depends on** — DEPLOY-001; continuous harvesting needs a host that stays up.
* **Source** — [phase-0-report.md §17](phase-0-report.md#17-corrections-from-phase-1-measurements).

### DATA-006

**MeSH-classified papers are reachable by no field.** — `WONTFIX` (2026-09-05)

Europe PMC classifies with MeSH descriptor *terms*, and Europe PMC is roughly
half the corpus. `ingest/taxonomy.py` does not map them, so those papers carry no
field and are excluded whenever a reader selects one.

* **Measured on the live corpus (2026-09-03)** — of 104,427 papers, 55,907
  (53.5%) carry at least one field. Of the 48,520 that do not, **18,792 carry
  topics that mapped to nothing and 29,728 carry no topics at all** — so MeSH
  is only two fifths of the gap, and the larger half is papers no source
  classified. That second number is DATA-007, not this entry.
* **The mapping is total over everything else.** Every one of the 13,822
  distinct unmapped values in that run is a MeSH descriptor; no arXiv archive
  or bioRxiv category went unrecognised at 104k papers.
* **Why deferred** — Europe PMC supplies the term and not its tree number, so
  mapping means shipping the MeSH descriptor file and a term-to-tree index. And
  the facet it would produce is biomedical-only: nearly every record would land
  in Medicine, which makes the field mean "came from Europe PMC".
* **Risk/impact** — a field filter that silently halves the corpus. Mitigated
  rather than hidden: `GET /fields` returns `papers_without_field` and the filter
  UI says the number in words.
* **Cheaper alternative worth measuring first** — how many Europe PMC papers
  already carry OpenAlex topics through deduplication. If the overlap is large,
  the gap closes by harvesting rather than by mapping.
* **That alternative is what shipped, and it is not harvesting.** Waiting for a
  harvest window to happen to cover a paper we already hold is a bet on
  coincidence. `ingest/enrich.py` asks OpenAlex about those papers *by DOI*
  instead, and merges the answer through the ordinary pipeline —
  [ingestion.md](ingestion.md#enrichment-asking-a-second-source-about-a-paper-we-already-hold).
  It closes both halves of the gap at once, because a paper reached this way
  gains OpenAlex topics whether it previously had unmappable MeSH (this entry)
  or nothing at all (DATA-007).
* **Answered on the live corpus (2026-09-05), and the answer is no.** The
  enrichment pass ran; the residue it left is 25,815 papers, and **12 of them
  carry MeSH**. The other 25,468 carry no topics in any vocabulary. A MeSH
  mapping — the descriptor file, the term-to-tree index, the biomedical-only
  facet — would recover twelve papers.
* **Why the two-fifths estimate was wrong.** It was taken before enrichment
  ran, and enrichment reached the MeSH-carrying half first: those papers had a
  DOI, because a record MEDLINE has indexed is a record with a publisher and a
  DOI. What the pass could not reach is the half with neither MeSH nor a DOI.
  So the residue is not a sample of the original gap, it is the complement of
  what a DOI lookup can see, and the 2/5 figure describes a population that no
  longer exists.
* **Closed** — `WONTFIX`. Not deferred: measured and refused. Reopen only if
  papers carrying MeSH-but-no-field grow by two orders of magnitude, which
  would mean MEDLINE indexing arriving *before* OpenAlex does — the reverse of
  what SRC-002 observed.
* **Source** — [ADR 0009](adr/0009-normalised-subject-fields.md).

### DATA-007

**29,728 papers carry no topics from any source.** — `CLOSED` (2026-09-05)

The field backfill measured it: 28% of the live corpus has an empty `topics`
array, so nothing classifies those papers — not a mapping gap like DATA-006, an
absence of input.

* **Diagnosed (2026-09-03)** — **every one of them is a Europe PMC paper**, and
  the other three sources have none at all:

  | source | papers | no topics |
  |---|---|---|
  | europepmc | 48,564 | **29,728** |
  | openalex | 46,012 | 0 |
  | arxiv | 10,131 | 0 |
  | biorxiv | 2,108 | 0 |

  Not a normalisation defect. Europe PMC carries MeSH only once MEDLINE has
  indexed a record, which happens months after publication — the connector
  already recorded this (SRC-002: 1 of 100 records carried MeSH in a fresh
  window). So the paper arrives before its classification does.
* **This collapses DATA-006 and DATA-007 into one problem.** 48,520 papers
  carry no field; 48,564 papers come from Europe PMC. Both halves of the
  field-coverage gap — MeSH-only and topicless — are that one source, and
  mapping MeSH would fix at most two fifths of it.
* **The lever is therefore enrichment, not mapping.** 91% of the Europe PMC
  slice carries a DOI, and an OpenAlex lookup by DOI returns topics with
  `field` already on them. That is the same work DATA-003 wants and it would
  close the field gap, not narrow it.
* **Built (2026-09-03)** — `ingest/enrich.py` and
  `scripts/enrich_from_openalex.py`. DOIs go out 50 to an OR filter because
  credits, not requests, are OpenAlex's binding limit: the whole gap is ~1,000
  list calls and ~10,000 credits against a 100,000/day quota. A paper that has
  been asked about keeps an OpenAlex `source_record` afterwards and is not
  asked again, so a second run is incremental rather than a re-scan — without
  that, the tail of DOIs OpenAlex does not index would be re-paid for forever.
* **Ran against the live corpus (2026-09-04/05).** 37,630 candidates at the
  start, 305 at the end — 37,325 papers classified. **Field coverage went from
  53.5% to 73.8%**, 72,587 of 98,402 papers. A 500-paper sample first: 495
  gained a field, 4 were declined by ingestion, 1 came back without topics, and
  zero DOIs were unknown to OpenAlex. Nothing founded a new paper, in the
  sample or the full pass.
* **The 91% was wrong.** Only ~60% of the fieldless slice carried a DOI
  (37,630 candidates out of a fieldless population of ~63,000 when the run
  began). The figure came from the MEDLINE-indexed part of Europe PMC and was
  generalised to all of it.
* **The residue is one shape, and it is not a tail.** 25,815 papers still carry
  no field. **25,480 of them have no DOI, all from Europe PMC, all with a
  PMCID, and 25,265 come from the `PMC` subset rather than `MED`** — the
  open-access full-text collection, which is not MEDLINE-indexed and so has
  neither MeSH nor, often, a publisher DOI. They are spread evenly across
  2009-2026 at 350-540 a year, so this is a structural slice and not an
  indexing lag. None has ever been asked of OpenAlex.
* **A PMCID lookup looked like the answer and is not. Do not build it.**
  Every one of the 25,480 carries a PMCID, and `ids.pmcid` is a valid OpenAlex
  filter — it parses, returns HTTP 200, and matches nothing. Probed against the
  API on 2026-09-05: over 50 open-access works, the `ids` block carried
  `openalex` (50), `doi` (50), `mag` (48) and `pmid` (33). **`pmcid` appeared
  zero times.** OpenAlex does not populate it, so the filter is a well-formed
  query against an empty field. A pass built on it would be correct code
  returning nothing for all 25,480 papers.
* **PMID does not rescue it.** OpenAlex does index `ids.pmid`, but only 215 of
  the 25,480 carry a PMID — 0.8%. These records are PMC-subset precisely
  because MEDLINE has not indexed them, and a PMID is what MEDLINE indexing
  issues.
* **Part of the residue is not a classification gap at all.** Europe PMC
  records matching `SRC:PMC AND NOT DOI:*` sample as *"Quiz Corner"* and
  *"Answers to Quiz Corner"* — journal front matter. Our own slice mixes that
  with genuine articles, so the share is unmeasured, but some fraction of the
  25,480 is material that should never have been admitted rather than material
  we failed to classify. That is a scope question for `ingest/scope.py`, not a
  taxonomy one, and it wants its own entry.
* **Closed at the ceiling** — field coverage 73.8%, and the remaining 26.2% is
  not reachable by any identifier lookup available to us. Title search is the
  only remaining join: no OR batching, so ~25,000 calls at ~250,000 credits
  against a 100,000/day quota, and fuzzy matching on title alone against the
  project's own rule that a false merge is worse than a miss
  ([core/ids.py](../src/academious/core/ids.py)). Not worth it.
* **Trigger to reopen** — OpenAlex populating `ids.pmcid`, which would make the
  original plan work unchanged; or a scope pass establishing how much of the
  25,480 is front matter, which may shrink the gap without classifying anything.

### DATA-008

**Zenodo deposits arrive once per version, and dedup keeps them apart.** —
`SUPERSEDED` by DATA-011 and DATA-012

`/papers?field=neuroscience` returns "Art as an Algorithmic Virus…" twice, under
`10.5281/zenodo.19407789` and `10.5281/zenodo.19542109`. Zenodo mints a DOI per
*version* plus a concept DOI for the record; identifier dedup sees two distinct
DOIs and the title-similarity path does not fold them because their DOIs
conflict, which [ADR 0004](adr/0004-preprints-linked-not-merged.md) treats as
decisive evidence of two works.

* **Sized on the live corpus (2026-09-03)** — Zenodo is **25,399 papers, 24% of
  the corpus, across 11,442 distinct titles**: 2.2 records per deposit. One
  title appears 26 times. It is 24,586 of the 40,206 papers involved in a
  duplicate title group, and 325 of the 607 future-dated papers. 19,676 are
  typed `preprint`, so the admission policy has no grounds to exclude them —
  they are research literature, deposited repeatedly.
* **Not all title duplication is this.** The next venues down the list are
  19th-century archives — *Edinburgh medical journal*, *The Hospital* — whose
  repeated titles are genuinely different articles called "Notes and news".
  Any fix must not fold those.
* **Risk/impact** — visible duplicates in the feed, and one work occupying
  several slots in a ranked page. It is a discovery-quality defect, not a
  correctness one.
* **What would fix it** — Zenodo's `relatedIdentifiers` carries
  `isVersionOf` pointing at the concept DOI, which is exactly the authoritative
  link `preprint_of` already models for bioRxiv. It arrives through OpenAlex, so
  the question is whether OpenAlex preserves it.
* **Trigger** — when feed duplication is worth a pass, or with any other work on
  `ingest/relations.py`.

### DATA-009

**607 papers claimed a publication date in the future.** — `DONE` (2026-09-03)

The feed orders by `published_date DESC`, so a record dated 2050-02-21 held the
first position on the site and would have held it for twenty-four years. Nothing
about the row looked broken.

* **Closed by** — `fix: stop believing publication dates from the far future`.
* **Measured before the fix** — 607 future-dated papers, **all from OpenAlex**;
  414 inside 2026, 95 in 2027, then a thin tail of 98 running out to 2050. 325
  of them were Zenodo deposits.
* **The distribution is the design.** The first group is not an error — journals
  postdate issues routinely, and a September article carrying a December issue
  date is correct metadata. So `ingest/dates.py` applies a *horizon* rather than
  a ban: a date more than a year ahead of ingestion is treated as unknown, and
  the paper falls to the end of a `NULLS LAST` ordering instead of the top.
* **Cleared, not clamped.** A fabricated date moved to the horizon is still
  fabricated and would still outrank everything published today. The raw payload
  is untouched, so the original survives in `source_record` and the rule can be
  replayed.
* **Applied once in the pipeline**, next to the corpus-admission gate, for the
  same reason: a rule enforced in four connectors is a rule the fifth will not
  have. `scripts/sanitise_dates.py` repairs what was already stored.

### DATA-010

**The feed ranked papers by the date they claimed.** — `DONE` (2026-09-03)

Ordering was `published_date DESC`. Journals postdate issues, so after DATA-009
cleared the absurd dates the whole first page of the live feed was still dated
2027 - correct metadata, ranked as though it were news.

* **Closed by** — `fix: rank the feed by when a paper became available`.
* **What it is now** — `feed_date`, a stored generated column holding
  `LEAST(published_date, created_at)`. A postdated paper sorts as arriving on
  the day it reached us; a genuinely old paper keeps its own date; an undated
  paper sorts last. `published_date` is still reported, it just no longer
  decides the order.
* **What the tests caught, which review would not have** — **PostgreSQL's
  `LEAST` skips NULL arguments.** `LEAST(NULL, current_date)` is today, so the
  first version of the column stamped every undated paper with its ingestion
  date and put it at the top of the feed: the exact defect the column exists to
  prevent, delivered by the fix for it. The expression carries an explicit CASE
  now.
* **Not applied to search.** `retrieval/lexical.py` still breaks relevance ties
  on `published_date`, which is defensible - a tie-break is not a ranking - but
  it is now inconsistent with the feed and worth revisiting with RETR-001.

### DATA-011

**Every non-Latin title normalised to the empty string.** — `DONE` (2026-09-03)

`normalise_title` folded with `[^a-z0-9]+`, which deletes rather than keeps
every character outside the ASCII alphabet. For a Chinese, Japanese, Korean,
Cyrillic, Arabic, Hebrew or Greek title that is the whole title: the dedup
blocking key came out empty. **3,819 papers in the live corpus held
`title_norm = ''` on 2026-09-03**, across 1,481 distinct titles.

* **Closed by** — `fix: stop deleting non-Latin titles in the dedup key`.
* **Nothing was wrongly merged.** `find_fuzzy` refuses a key shorter than 12
  characters, so an empty key matched nothing rather than everything. The
  failure was the mirror image and silent: a paper with a non-Latin title could
  only ever deduplicate by identifier, so a second record of it stayed a second
  paper permanently.
* **Two changes, not one.** The character class is now `[\W_]+`, which is
  Unicode-aware; and the 12-character floor became a *weight*, because a
  character count is a Latin character count and would still have refused
  `基于量子计算的拓扑优化` - eleven characters, and a complete title. A
  dense-script character counts for three.
* **Side effect, deliberate** — Greek letters and mathematical symbols in
  otherwise-Latin titles are now kept rather than deleted, so `IL-1β` keys as
  `il 1β` instead of `il 1`. 33 of 3,070 papers in the development corpus
  change. More faithful: `TGF-β1` and `TGF-β2` are different papers.
* **Backfill** — `scripts/backfill_title_norm.py`. It does not merge anything
  retroactively; deduplication runs at ingestion, so this makes future harvests
  able to match those papers. Existing duplicates of them remain.
* **Found while investigating** — DATA-008. The Zenodo duplicate groups turned
  out to be led by 3,577 papers sharing an empty key, which is what exposed
  this.

### DATA-012

**Zenodo carries automated deposits the admission policy has no rule for.** —
`DONE` (2026-09-03)

Sampling the duplicate groups for DATA-008 turned up what they actually are:

| group | papers | what it is |
|---|---|---|
| empty title key, one surname | 3,577 | Chinese titles, buzzword recombinations (自适应/量子/拓扑/优化), deposited in a week |
| `windows archived 2026 08 30` and similar | ~150 across ~12 groups | one depositor's personal technical notes |
| `jincheng zhang` | 14 | a person's name as the title |

* **Every group is dated within one week of 2026-09-03**, so this arrived
  through the current OpenAlex harvest, and OpenAlex types the deposits
  `preprint` - which is why `ingest/scope.py` admits them. The corpus-admission
  policy classifies by *work type*, and these are the right work type and the
  wrong content.
* **Risk/impact** — a single depositor can inject thousands of records into the
  corpus, and they surface in the feed and in search. This is not a duplication
  problem, which is what DATA-008 assumed.
* **Closed by** — `feat: require corroboration for repository deposits`.
* **The quality gate was the plan, and it measured wrong.** Sampling 900 live
  papers: the Zenodo slice had abstracts on 98.4% and authors on 100%, while
  31.9% of legitimate non-Zenodo OpenAlex records had no abstract at all.
  Requiring an abstract would have rejected 1.6% of the spam and a third of the
  real corpus. The spam is well formed; completeness is not evidence.

  | slice | no abstract | no authors |
  |---|---|---|
  | openalex / Zenodo | 1.6% | 0% |
  | openalex / elsewhere | 31.9% | 0% |
  | europepmc | 2.0% | 0.5% |

* **What shipped instead** — corroboration. A deposit in a repository that
  accepts anything may *enrich* a paper the corpus already holds but may not
  *found* one. Automated deposits exist nowhere else by construction, so they
  never pass; a Zenodo copy of a real paper merges into it.
* **Found by the dry run, before it removed anything** — testing the DOI prefix
  alone marked a moderated arXiv submission for deletion, because its author had
  registered a Zenodo DOI for it. A prefix says where the *identifier* was
  minted, not where the work was published. Sources that vouch for their own
  contents - arXiv, bioRxiv, Europe PMC, PubMed - are now exempt, and the dry
  run went from one false positive to zero.
* **What it deliberately costs** — a real paper deposited only to Zenodo and
  indexed nowhere else is excluded. Recoverable: payloads are kept, so a later
  rule can readmit them without re-harvesting.
* **And the same mistake again, one layer up.** The first live dry run, over
  116,390 papers, flagged 29,457 for removal - and its venue table held 458
  papers in *Open MIND*, 24 in the World Journal of Pharmacy, 20 on arXiv and
  a few hundred more. Small journals routinely mint DOIs through Zenodo, so the
  prefix was condemning work that was *published in a journal*. Exempting
  self-vouching sources had fixed half the lesson; venues vouch too. The rule
  now asks the venue first (`primary_location.source.type` of journal,
  conference, book series or ebook platform) and the prefix speaks only when
  the venue said nothing useful.
* **The dry run is what caught it, twice.** Neither error was visible in the
  code or in a test written from the same assumption as the code. Both showed
  up in a table of what the rule was about to delete, which is the argument for
  every prune in this project defaulting to a report.
* **Recovery** — `scripts/readmit_orphaned.py`, and it had to be written: a
  re-harvest would never have restored those papers. `process_record` skips a
  payload whose content hash is unchanged, and an orphaned record is
  byte-identical to what is stored, so it would have been skipped forever. The
  replay passes `force=True` to say that the rule changed rather than the
  record.
* **Supersedes the version-folding plan (DATA-008).** Folding versions would
  have merged spam into fewer pieces of spam.

---

## 7. Sources and ingestion

### SRC-001

**PubMed connector.** — `DEFERRED`

Named in the Phase 2 roadmap row. NCBI E-utilities: 3 req/s without a key, 10
with a free key; `tool` and `email` must be *registered*, not merely sent; large
jobs are asked to run at weekends or 21:00–05:00 US Eastern, and that is enforced
with IP bans.

* **Risk/impact** — biomedical freshness and volume. The current corpus is
  preprints only, which shapes every retrieval measurement taken so far.
* **Depends on** — an NCBI API key and a registered tool/email.

### SRC-002

**Europe PMC connector.** — `DONE` (2026-09-01) — built and tested, not yet harvested live

* **Closed by** — `feat: Europe PMC connector over the open-access subset`.
* **What was built** — `sources/europepmc/{client,normalise,connector}.py`, four
  payloads captured from the live API in `tests/fixtures/europepmc/`, and 24
  tests across `test_europepmc.py` and `test_harvest_pagination.py`.
* **Scope decision** — `ACADEMIOUS_EUROPEPMC_QUERIES` defaults to
  `OPEN_ACCESS:Y`. Europe PMC's terms prohibit automated bulk download of
  anything outside the open-access subset, and a default that has to be widened
  deliberately is the only version of that rule a scheduler cannot break by
  accident. See [sources.md](sources.md#europe-pmc).
* **What it adds that nothing else does** — MeSH descriptors (topics under
  scheme `mesh`), author affiliations, and peer-reviewed non-preprint records,
  which the corpus has never held. It is the first source to give DATA-002 a
  taxonomy that is not OpenAlex's.
* **What was deliberately left out** — the `Preprint of` link in
  `commentCorrectionList`. The payload's own `note` says it is a title-first
  author match and it carries a citation string rather than a DOI, so promoting
  it to a relation would put a guess in the graph. bioRxiv's `/pubs/` map
  remains the only authoritative link.
* **Verified against live traffic** — one real page, no database: 100 of 100
  records normalised, 87 peer reviewed, 13 preprints, 99 with an abstract, all
  100 with an open-access location. **1 of 100 carried MeSH**, because MEDLINE
  indexes months after publication — which is precisely why the harvest window
  filters on `UPDATE_DATE`: the paper returns when it is indexed.
* **Validated against the development database on 2026-09-01** — four bounded
  runs, 1,203 records fetched, **306 papers** carrying Europe PMC provenance.
  Ingestion, deduplication, provenance and the read API all behave correctly;
  the full evidence is in [sources.md](sources.md#first-live-harvest-2026-09-01)
  and the numbers are summarised under SRC-005.
* **What the harvest proved** — identifier dedup folds a Europe PMC record into
  an existing bioRxiv paper (3 of 3 probed DOIs updated, 0 duplicated) and the
  abstract precedence table then hands the abstract to Europe PMC; a source
  outage mid-run marks the run `failed` and leaves the cursor where it was, so
  nothing is skipped; a re-run hash-skips 480 of 500 records.
* **What it changed** — the stored cursor now carries a fingerprint of the query
  that minted it, not only the window. Two expressions share one `source_cursor`
  row, and a mark replayed against a different expression is not rejected by the
  API, only misapplied. Found by hitting it: a DOI-scoped probe run overwrote
  the open-access window's cursor.
* **Still open** — no *scheduled* harvest (SRC-006). The subset-composition
  problem was SRC-005 and is closed; the frontend filter (WEB-011) is now
  READY. DATA-005's ingestion volumes remain estimates.
* **Depends on** — DEPLOY-001 for a sustained run, exactly as SRC-004 does.

### SRC-003

**Unpaywall fallback.** — `DEFERRED`

OA resolution today comes from OpenAlex. Unpaywall is the fallback leg of the
resolution chain in [open-access.md](open-access.md).

* **Depends on** — a registered Unpaywall email.

### SRC-004

**OpenAlex harvesting into the live corpus.** — `READY`

The OpenAlex connector exists and is tested against captured fixtures. It is not
running against live data at volume, which is why the corpus is arXiv and bioRxiv
only.

* **Why deferred** — needs an API key (free, but **required since 2026-02-13**;
  keyless is 100 credits/day, demo only) and a sustained harvest, which wants a
  host that stays up.
* **Risk/impact** — the **highest-leverage unblocking item in the data layer**.
  It unblocks DATA-002 (taxonomy) and through it WEB-003 (feed by field),
  exercises DATA-003, adds peer-reviewed non-preprint content the benchmark has
  never seen, and makes DATA-005 answerable.
* **Depends on** — `ACADEMIOUS_OPENALEX_API_KEY`; DEPLOY-001 for a sustained run.

---

### SRC-005

**Corpus-admission policy for tertiary literature.** — `DONE` (2026-09-01)

Was: *Europe PMC's open-access subset is majority tertiary literature.* 173 of
the first 306 papers were NCBI Bookshelf chapters — StatPearls and GeneReviews —
105 of them with no author list, against 47 journal articles.

* **Closed by** — `feat: corpus-admission policy for tertiary literature`.
* **The decision** — Academious answers *what new research came out that I would
  probably care about?*, so the corpus is research literature: articles,
  preprints, reviews, conference papers, dissertations, reports. Excluded are
  tertiary reference material (books, book chapters, reference entries) and
  records that are not a work at all (conference abstracts, editorials, letters,
  comments, book reviews, corrections, retraction notices). **Reviews stay in** —
  a systematic review is research synthesis, not a reference work.
* **Where it lives** — [`ingest/scope.py`](../src/academious/ingest/scope.py),
  one policy for every source. Connectors map their upstream vocabulary onto
  `scope.WorkType`; the policy decides admission, applied in `normalise` and
  enforced again in the pipeline. **PubMed (SRC-001) inherits this**: it needs a
  publication-type mapping and nothing else. The two per-source exclusion tables
  that used to disagree are gone.
* **How Bookshelf is identified** — structurally, never by venue name.
  `hasBook` and the `NCBI_Bookshelf` full-text site each fired on 174 of 174
  Bookshelf records and 0 of 132 others. Publication type cannot do it: MEDLINE
  types GeneReviews chapters `Review`, exactly as it types a review article.
* **Unknown types are admitted**, deliberately. Dropping an unrecognised type
  silently loses research; admitting one shows a visible, harmless row. Five of
  618 papers sit there today, all typed `other` by PMC.
* **The already-harvested records** — [`scripts/prune_out_of_scope.py`](../scripts/prune_out_of_scope.py)
  replays stored payloads through the current policy and removes what would no
  longer be admitted. 179 papers removed, of which 174 Bookshelf, 3 book
  reviews, 1 award announcement, 1 addendum; every one inspected, no research
  paper among them. It is reproducible after the *next* policy change too, which
  a hand-written DELETE would not have been.
* **Result** — the Europe PMC slice is now 618 papers: 438 articles, 101
  preprints, 74 reviews, 5 unknown; **0 Bookshelf**; 98% with authors, 100% with
  a venue, 91% with a DOI, 90% with an abstract. Unblocks WEB-011.

### SRC-006

**Europe PMC harvest is scheduled but unmeasured at volume.** — `BLOCKED`

Four bounded runs of 200–500 records each is not a sustained harvest. The window
holds ~120,000–152,000 open-access records; at 100 records a page and 3 req/s,
that is a job measured in hours, and the ingest rate observed here was
~0.28 s/record, dominated by the database rather than the API.

* **Depends on** — DEPLOY-001. A host that is up is the prerequisite, and this
  entry exists so that a successful bounded run is never mistaken for one.
* **Also unmeasured** — DATA-004 (`halfvec` at scale), DATA-005 (real ingestion
  volumes), RETR-004 (retrieval quality beyond ~2.5k papers) all still want the
  same thing.

### SRC-007

**OpenAlex incremental harvesting needs a paid plan.** — `ACCEPTED`

`from_updated_date` — the filter the connector used to ask for everything
changed since the last cursor — is now a Premium, Institutional or Partner
feature. A free-tier request for it is answered **429 with a "Plan upgrade
required" body**, not 402 or 403.

That status is why this cost an hour to find: every layer above reads 429 as a
rate limit, so the client backed off and retried five times, the run failed as
`rate limited`, and the actual explanation was in a response body the HTTP
layer discarded. A key rotation was tried first, because that is what the
symptom pointed at.

* **Resolution** — `ACADEMIOUS_OPENALEX_INCREMENTAL_FIELD`, defaulting to
  `publication_date`, which every tier allows. The sort moves with it: a cursor
  walking one ordering while the window bounds another can skip records
  silently.
* **What is given up** — records that change *after* publication. A paper that
  gains a DOI, an abstract or an open-access location next week is not
  re-fetched, so corrections and late metadata are missed until something else
  brings the record back. For discovery of new work, which is what Phase 2
  needs, publication date is the right axis anyway.
* **Also fixed** — the 429 branch in `core/http.py` now carries the response
  body into the error message. Every other 4xx branch already did; the one
  status where the server explains itself was the one throwing the explanation
  away.
* **Trigger to revisit** — if an OpenAlex plan is ever bought, set the field
  back to `updated_date` and nothing else changes.

## 8. Frontend

### WEB-011

**Europe PMC is not offered in the frontend source filter.** — `DONE`

`SOURCES` in `web/src/lib/filters.ts` listed arXiv, bioRxiv/medRxiv and OpenAlex.
The backend already filtered on `source=europepmc` correctly, so this was one
line of frontend transcription.

* **Unblocked** — SRC-005 closed the corpus-quality objection. The slice is now
  438 journal articles, 101 preprints and 74 review articles, with no reference
  chapters in it.
* **Resolution** — the entry is in `SOURCES`, and the corpus-description copy in
  `AppShell.tsx` now names Europe PMC alongside arXiv and bioRxiv/medRxiv. The
  filter UI was not redesigned.
* **Note** — the `FilterPanel` test that claimed to list "every source the
  backend knows about" asserted a hard-coded count of three, so adding a
  connector broke the test that existed to catch a missing connector. It now
  counts against `SOURCES` and compares the rendered labels.

### WEB-012

**Retraction Watch attribution is owed and not given.** — `DONE` (2026-09-03)

The dataset is CC-BY 4.0: commercial use permitted **with attribution**, which
is the whole of the consideration. Academious derives `retraction_status` from
it and shows a retraction badge on cards and detail pages. The frontend never
names the source - searching the codebase for "Retraction Watch" returns
nothing.

* **Closed by** — `feat: license the project, and pay the attribution we owe`.
* **Resolution** — the footer credits the Retraction Watch database and
  Crossref, links both, and names CC-BY 4.0. `NOTICE` carries the same for
  anyone redistributing the code.
* **Asserted, not merely written** — four tests in `AppShell.test.tsx`. Nobody
  removed this credit; it was never added, and nothing failed for the whole life
  of the feature. A test is what turns "we remembered" into "we cannot forget".
* **Fixed with it** — the corpus description omitted OpenAlex, 42% of the
  papers. Not a breach, since CC0 asks nothing; it was simply untrue.
* **Source** — [licensing.md §4](licensing.md#4-obligations-we-are-not-currently-meeting).

### WEB-001

**Visual design is a baseline, not a finished appearance.** — `DEFERRED`

The design system is a deliberate starting point: tokens in
`web/src/styles/tokens.css`, restrained palette, no decoration. Components
reference tokens and do not invent scales, so a later visual pass edits one file
rather than hunting pixel values through pages.

* **Status** — *intentional scope for the milestone that shipped*, and a real
  outstanding item. A dedicated design refinement pass is pending.
* **Trigger to revisit** — before anything public-facing is announced.
* **Related** — WEB-006 and WEB-007 both belong to that pass.

### WEB-002

**Filter UI over the filters `/papers` supports.** — `DONE` (2026-08-31)

`GET /papers` accepts `source`, `preprints`, `peer_reviewed` and `open_access`,
applied in SQL before pagination. The feed now surfaces all four, carried in the
query string so a filtered feed is linkable.

* **Closed by** — `feat: filter the feed by source, type and availability`.
  Frontend only; no backend file changed.
* **What it did not cover** — search, which accepted no filter parameters. That
  asymmetry was closed by WEB-010 on 2026-09-01; the panel's caveat is gone
  because there is no longer anything to caveat.
* **Source** — [frontend.md §6](frontend.md#6-filtering-the-feed),
  [api.md §2](api.md#filtering).

### WEB-003

**Feed by field.** — `DONE` (2026-09-02)

`GET /papers` and `GET /search` take a repeatable `field` parameter, `GET
/fields` publishes the vocabulary with per-field paper counts, and the shared
`FilterPanel` carries the control on both surfaces.

* **Closed by** — `feat: browse and search by subject field`.
* **What unblocked it** — the live OpenAlex harvest (SRC-004), which put 44,777
  papers carrying `topics[].field` into the corpus and made DATA-002 answerable.
* **The decision it needed** — not "expose the filter" but "which vocabulary".
  OpenAlex's field is on 43% of papers; passing it through would have shipped a
  filter whose recall depends on which connector found a paper. The mapping onto
  one vocabulary, and why MeSH is left out of it, is
  [ADR 0009](adr/0009-normalised-subject-fields.md).
* **What is still not reachable** — papers classified only in MeSH, which is
  most of the Europe PMC half of the corpus. That is DATA-006, and the number is
  published on `/fields` rather than left to be inferred.
* **Source** — [`ingest/taxonomy.py`](../src/academious/ingest/taxonomy.py),
  [api.md §5](api.md#5-get-fields), [frontend.md §6](frontend.md#6-filtering).

### WEB-004

**SEO and prerendering.** — `DEFERRED`

The Phase 0 decision (§11.7, option a) was SPA now, prerender later, and the API
already returns everything a full page render needs. Paper pages are the only
content with long-tail search demand and are the acquisition surface.

* **Status** — *technical debt taken knowingly*, with the debt's shape recorded
  when it was taken.
* **Risk/impact** — a client-rendered SPA gets essentially zero organic traffic on
  paper pages. Phase 0 risk #10 is "a good feed nobody finds".
* **Scope when picked up** — prerendered indexable public pages, stable canonical
  URLs, titles and descriptions, canonical tags, OpenGraph, scholarly structured
  data, and a sitemap.
* **Depends on** — DEPLOY-005; canonical URLs need the final domain.

### WEB-005

**Offset pagination only.** — `DEFERRED`

Offsets are capped by the backend at 10,000, which PostgreSQL serves by counting
rows. Cheap at 2,455 papers, and the cap is what keeps it cheap.

* **Trigger to revisit** — when corpus size makes deep offsets expensive, or when
  a caller legitimately needs to page past the cap.

### WEB-006

**Search returns a fixed 20 results.** — `DEFERRED`

The backend permits up to 50. No control is exposed.

* **Status** — *intentional scope*, not a defect. It belongs to the design pass,
  where it is a question about the shape of a results page rather than a
  parameter to expose.

### WEB-007

**Colour contrast was set by hand, not verified in a browser.** — `DEFERRED`

`axe` colour-contrast checks are unreliable under jsdom, which has no canvas.
Ratios were computed from the tokens by hand against WCAG AA.

* **Trigger to revisit** — during the design pass (WEB-001), in a real browser, in
  both light and dark schemes.

### WEB-008

**No analytics.** — `WONTFIX`

No analytics or search history is sent anywhere and no query is sent to a third
party. Device-local storage now holds bookmarks, the reader's research-profile
draft, and a bounded recommendation interaction history; it is product state,
not telemetry, and remains on that device.

* **Why** — a decision, not an omission. Reversing it is a privacy decision to
  take and document deliberately — see SEC-009 and PROD-002.

### WEB-009

**Personalisation is device-local; no accounts or sync.** — `DONE`
(2026-10-08)

Public browsing and device-local personalisation still require no account.
Consented verified accounts now add durable profile and saved-paper sync,
attributed impressions, explicit-feedback events, recent-sequence and
collaborative candidates, and bounded per-reader ranker tuning. Account deletion
cascades through the personal state. See ADR 0012; backup retention remains an
operations obligation under PROD-002 and DEPLOY-006.

### WEB-010

**`/search` accepts no filters, so filtering stops at the feed.** — `DONE` (2026-09-01)

`GET /search` now takes `source`, `preprints`, `peer_reviewed` and `open_access`,
in the same spelling and with the same semantics as `/papers`. The search page
renders the same `FilterPanel`, and submitting a search carries whatever filters
the URL already holds.

* **Closed by** — `feat: filter search results, not just the feed`.
* **Smaller than estimated, and worth recording why.** The deferral assumed a
  retrieval change. There was none: `RetrievalService.search_by_interest` already
  accepted `search_filters` and threaded it through lexical, semantic and hybrid,
  which had been true since Phase 2. Only the router declined to expose it. The
  benchmark re-verification the entry called for reduced to one assertion — that
  an unfiltered search still passes `SearchFilters()` — because a request with no
  filter parameters is unchanged, so every Phase 2 number still describes this
  endpoint.
* **What proves filtering precedes ranking** — a model-marked test builds a
  corpus of alternating preprints and journal articles and asks for three
  preprints. Filtering after ranking would return however many of the top three
  happened to be preprints; filtering before it returns three. That distinction
  is the whole point of doing the work in SQL, so it is asserted rather than
  assumed.
* **Deliberately still not exposed** — `retraction`, whose default keeps
  withdrawn work out of ordinary discovery and is a product decision rather than
  a caller preference; and `published_from` / `published_to`, which
  `SearchFilters` supports but no interface needs yet.
* **Source** — `src/academious/api/routers/search.py`,
  [api.md §4](api.md#4-get-search), [frontend.md §6](frontend.md#6-filtering).

---

## 9. Product-level and future-feature

The roadmap sequences the product; see
[phase-0-report.md §13](phase-0-report.md#13-phased-implementation-plan). Only
items with open engineering consequences are recorded here.

### PROD-001

**A generative explanation layer changes the threat model.** — `DEFERRED`

Roadmap Phase 5. Gated on SEC-007, which is done *before* the code, not after it.
Also carries Phase 0 provenance obligations — `basis` is NOT NULL, and never
full-text framing when only the abstract was seen — and a hard monthly cost cap.

### PROD-003

**The code has no licence, so it is all rights reserved.** — `DONE` (2026-09-03)

No `LICENSE` file, no `license` field in `pyproject.toml`. Absent a licence,
exclusive copyright applies: nobody may copy, modify or redistribute the code,
and publishing the repository does not change that.

* **Closed by** — `feat: license the project, and pay the attribution we owe`.
* **Resolution** — Apache-2.0, verbatim in `LICENSE`, `Copyright 2026 Joshua`,
  declared in `pyproject.toml` so the metadata and the file cannot drift apart.
  Chosen over MIT for the express patent grant, which matters for a retrieval
  and ranking system.
* **Worth stating once** — copyright needed no registration; it existed from the
  moment the code was written. The missing file was never a missing right, it
  was the absence of a grant of rights already held.
* **Source** — [licensing.md §1](licensing.md#1-the-code-undecided-which-means-all-rights-reserved).

### PROD-004

**Abstracts are stored and re-served without an established legal basis.** —
`DEFERRED`

Publisher abstracts are frequently claimed as copyrighted works. Academious
stores them and serves them publicly - a preview on `/papers`, the whole text on
`/papers/{id}`. The policy table in open-access.md asserts "Yes, with
attribution and a source link" and its Basis column is **empty**.

* **What is defensible today** — the corpus is overwhelmingly preprints and
  open-access literature whose abstracts the source itself distributes under
  permissive terms; every abstract carries attribution and a link out.
* **What is missing** — that every major discovery service does the same is an
  argument from practice, not a legal basis. No review has been done.
* **Risk/impact** — grows with the corpus, and grows sharply if paywalled
  publisher metadata ever enters it through a new connector.
* **Trigger** — before any public announcement, and immediately if a connector
  is added whose terms are less permissive than the current four.
* **Source** — [licensing.md §3](licensing.md#3-content-what-we-store-and-on-what-basis).

### PROD-005

**Frontend dependencies are not licence-inventoried.** — `DEFERRED`

The Python stack is inventoried in licensing.md §5. The frontend's is not, and
it is the half that actually *distributes*: bundles ship to browsers, which is
conveyance, so a copyleft package there would carry obligations the backend's
`psycopg` does not.

* **Trigger** — with PROD-003, since the answer feeds the licence choice.

### PROD-002

**Accounts turn query logs and interest profiles into privacy assets.** —
`IN PROGRESS` (2026-10-08)

Consented accounts now store profiles, saved papers and recommendation events on
the server. Consent provenance, private caching, reader-scoped access, deletion,
and deliberately content-free event logging are implemented. Production remains
blocked on a backup retention/erasure policy and operational privacy review.

* **Consequences to carry in** — SEC-008 (real per-user quotas), SEC-009 (the
  logging decision), DEPLOY-006 (backups must exist before real user data does).
