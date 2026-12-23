# The frontend

React + TypeScript + Vite, in `web/`. It consumes the public read API described
in [api.md](api.md), including the optional account surface.

```
web/
  src/
    api/         types mirroring the backend schemas, the HTTP client, errors
    hooks/       useRequest - one request, cancelled when it stops mattering
    components/  AppShell, Tiles, PaperRow, FilterPanel, Pagination, states, icons
    pages/       one file per screen, each with its own CSS
    library/     what a reader has saved, answered and read, for guests and accounts
    auth/        session bootstrap and current-reader context
    lib/         URL safety, formatting, filters, device storage, choosing tiles
    styles/      design tokens, then global element defaults
    test/        setup, factories, captured API fixtures, a11y and journey tests
```

---

## 1. Development setup

```bash
# Terminal 1 - the API
ACADEMIOUS_CORS_ALLOWED_ORIGINS=http://localhost:5173 \
  uvicorn academious.api.main:app --reload --port 8000

# Terminal 2 - the frontend
cd web
npm install
cp .env.example .env.local     # VITE_API_BASE_URL=http://localhost:8000
npm run dev                    # http://localhost:5173
```

### Local CORS

Backend CORS is **empty by default**, which allows no browser origin at all.
That is deliberate and is not relaxed for development: instead the dev origin is
named explicitly through the environment.

```bash
ACADEMIOUS_CORS_ALLOWED_ORIGINS=http://localhost:5173
```

Vite is pinned to port 5173 (`strictPort: true`) so this value stays correct - a
dev server that silently moved to 5174 would produce CORS failures that look
like backend bugs.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on 5173 |
| `npm run build` | Typecheck, then production build to `web/dist` |
| `npm run preview` | Serve the built output |
| `npm run typecheck` | `tsc -b` only |
| `npm run lint` | ESLint |
| `npm test` | Vitest, once |

---

## 2. Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | same origin | Base URL of the API, no trailing slash |

**Every `VITE_*` value is inlined into the JavaScript bundle at build time and
is public.** It is readable by anyone who opens the site. Never put a secret, a
key, a database URL or a credential there. The bundle needs none. Authentication
uses an HTTP-only cookie that JavaScript cannot read; the only local marker says
whether checking for a session is worth a request.

An unset `VITE_API_BASE_URL` means "same origin", which is a valid production
configuration when a reverse proxy serves the static build and the API from one
hostname.

---

## 3. Routes

| Route | Page |
|---|---|
| `/` | Landing page. Goes to `/mix` for anyone signed in or with interests on this device |
| `/welcome` | Setup in three steps, then a first mix. `?topic=` fills in the first topic |
| `/mix` | The latest mix, or the quiet screen once it is read |
| `/mix/read`, `/mixes/:id/read` | The reader. `?paper=2` or `?paper=end` is the place in it |
| `/mixes`, `/mixes/:id` | Previous mixes |
| `/search` | Results for `?q=`, or the newest papers without it |
| `/papers/:id` | One paper |
| `/saved` | Saved papers, not read yet and read |
| `/interests` | Topics, fields, example papers and what to leave out |
| `/account` | Mix emails, sign out, delete. `?reset_token=` chooses a new password |
| `/signup`, `/signin` | Account forms, for guests only |
| `/verify?token=`, `/emails/stop?token=` | Reached from emails |
| `/privacy`, `/terms` | Legal pages |
| `/feed`, `/profile` | Old addresses, redirected to `/mix` and `/interests` |

The landing page, setup, sign-in and the reader sit outside the menu, because
each asks for one thing. Everything but the landing page and the mix is loaded
when first opened.

### Guests and accounts

A guest's interests, first mix, saves and answers live in `localStorage`
(`lib/profileStorage.ts`). Once an account's email is confirmed,
`library/carryOver.ts` moves each part to the server and clears it from the
device only after the server has it. Until then a signed-in reader is treated as
a guest, and the mix page says so. Pages ask `useLibrary()` and `useMix()` and do
not need to know which kind of reader they have.

Saves, answers and reads show at once and are put back if the server refuses.

---

## 4. API client architecture

```
components  ->  pages  ->  api/client.ts  ->  HTTP
```

Components never call `fetch`. `api/client.ts` is the only module that does, and
it owns the base URL, query-string construction, response typing and error
normalisation. `api/types.ts` transcribes the backend response schemas, so a
field rename upstream becomes a compile error rather than `undefined` in a
paragraph.

Every failure becomes an `ApiError` with a `kind` - `not_found`,
`invalid_request`, `rate_limited`, `capacity`, `server`, `network`, `malformed`.
Pages branch on `kind`, never on message text.

### No data-fetching library

The roadmap named TanStack Query. This milestone uses plain `fetch` behind the
typed client instead, for reasons specific to this API:

* The only shared, changing state is what a reader has saved, answered and read.
  `LibraryProvider` holds it in one place, so there is no cache to invalidate.
* **Background refetching would spend the user's rate-limit budget.** The
  backend allows 20 searches a minute per client; refetch-on-focus and
  refetch-on-reconnect are exactly the behaviours that would consume it without
  the user asking for anything.
* The whole client is around 150 lines and does not grow with the number of
  endpoints.


### No automatic retries

The backend answers `429` when a client exceeds its budget and `503` when the
two-slot inference gate is saturated. Retrying those automatically converts
backpressure into a retry storm - the precise failure those controls exist to
prevent. Retrying is a button, and the user decides.

---

## 5. Rate-limit-aware search

The backend budget is 120 reads and 20 searches per minute per client. The
frontend is built not to spend it accidentally:

* **Search on submit, never on keystroke.** Search-as-you-type would exhaust a
  minute's budget in one typed phrase, mostly on prefixes nobody wanted results
  for. A test asserts that typing produces zero requests.
* **One submission, one request.** Asserted by test.
* **No speculative prefetching.** Nothing is fetched before the user asks for it.
* **Obsolete requests are cancelled.** `useRequest` aborts the request in flight
  when the query changes or the user navigates away, so an abandoned search
  stops occupying one of the backend's two inference slots.
* **StrictMode does not double-spend.** React's development double-invocation is
  cancelled by the same cleanup rather than completing twice.

---

## 6. Filtering

`GET /papers` and `GET /search` accept the same five filters - source, subject
field, preprint policy, peer-review and open-access - and both apply them in
SQL, before paging and before ranking respectively. One page, `/search`, uses
both: the newest papers until something is searched for, then the results.

| Control | Query parameter | Values |
|---|---|---|
| Source | `source`, repeatable | `arxiv`, `biorxiv` (which covers medRxiv), `europepmc`, `openalex` |
| Field | `field`, repeatable | 26 subject slugs, e.g. `computer-science` |
| Type | `preprints` | `any`, `only_preprints`, `exclude_preprints` |
| Peer-reviewed only | `peer_reviewed` | `true` |
| Open access only | `open_access` | `true` |

### The field control says what it hides

The 26 fields are a constant in `lib/filters.ts`, transcribed from
`ingest/taxonomy.py`, because reading a URL cannot wait for a request. The page
offers one at a time; an older link that names several still works and shows how
many. While a field is chosen, a line under it says that papers with no field are
hidden: roughly half the corpus comes from Europe PMC, which classifies in MeSH,
and MeSH is not mapped onto these fields
([ADR 0009](adr/0009-normalised-subject-fields.md)).

### The URL is the state

Filters live in the query string exactly as the offset and the search query do.
`FilterPanel` is fully controlled and holds nothing; the page reads the filters
out of the URL, sends them to the API, and writes every change back. There is
therefore one place a filter can be described from, and a filtered feed - or a
filtered set of search results - is a page you can link to, bookmark and reach
again with the back button.

On the search page the query survives every filter change: `changeFilters`
rewrites the query string and puts `q` back. Losing it would drop the reader on
an empty search page, which reads as the search having broken.

Only values that differ from the backend's own defaults are written, so an
unfiltered feed has a clean URL and an unfiltered request is byte-identical to
the one the feed made before filters existed.

### A hand-edited URL must not become an error page

Everything in the query string is untrusted input. The backend validates its
enums strictly, so `?source=nonsense` would be a 422 - a broken page for what is
really a typo. `parseFilters` drops what it does not recognise instead of
forwarding it: unknown source keys, unknown field slugs, unknown preprint
policies, and any value other than `true` for the two booleans. The field case
is the sharpest - the backend answers an unknown slug with a 422 by design, so a
typo in a shared link would render an error page rather than a feed. Sources are also de-duplicated and
ordered canonically, so two URLs that mean the same thing produce the same
request.

### Changing a filter returns to the first page

Page three of an unfiltered feed is not page three of a filtered one, and there
may be no page three at all. Keeping the offset across a filter change shows an
empty page for results that do exist, so the offset resets to zero. Paging, by
contrast, keeps the filters.

### Applied immediately, unlike search

There is no *Apply* button. The read budget is 120 requests a minute against
roughly 12 ms of database work, so a request per toggle is affordable. Search is
the opposite case - each search costs about 160 ms of SPECTER2 inference against
a 20-per-minute budget - which is why it stays submit-driven. The two controls
behave differently because the work behind them differs by more than an order of
magnitude.

### Filtering stays on the backend

`/search` applies the filters to the
candidate set before ranking, so a filtered search fills its page; filtering the
rendered results here would shrink a page of twenty to three and make recall
depend on how aggressive the filter was.

### Empty is two different situations

With nothing searched for: no results with no filters set means the corpus has not been
populated; no results with filters set means the filters excluded everything.
After a search: no results with no filters means nothing in the corpus matched the
query; with filters, papers may well match the query and fail the filters. These
read identically if you only count rows, so each is a separate state and the
filtered one offers a way out.

---

## 7. Design system

The direction and the reasons are in [`.impeccable.md`](../.impeccable.md).
Colours, the typeface and the page margin are in `styles/tokens.css`; buttons,
inputs and chips in `styles/global.css`; every animation in `styles/motion.css`.
Each component and page keeps its own CSS beside it. The layout changes at 760px,
where the menu moves to the bottom, and at 1000px, where two columns become one.

`components/Tiles.tsx` draws the six tiles and everything made of them: a mix's
cover, the row of tiles on a previous mix, the slots that fill as papers are
found, and the wall on the landing page. `lib/tiles.ts` gives each paper a tile
from its id, and avoids repeats within a mix. The email uses the same choice from
`mixes/tiles.py`, with the pictures in `public/email/`. A test holds both to the
same answers. `scripts/build-icons.py` draws those pictures, the icons and the
social card.

Animations start hidden and end plain, so a page whose animations never run is
still complete, and `prefers-reduced-motion` turns all of them off. There is no
dark mode.

---

## 8. Security assumptions

The frontend does not weaken any backend control, and it is not a security
boundary itself. Every bound it applies is also enforced server-side.

| Concern | How it is handled |
|---|---|
| XSS | React escapes all rendered text. `dangerouslySetInnerHTML` is used nowhere, and paper metadata is treated as untrusted content. Tested with markup-bearing titles, abstracts, authors and venues |
| Hostile URLs | Every external URL passes `safeExternalUrl`, which allows only `http:` and `https:`. `javascript:`, `data:`, `file:`, `blob:` and anything else render as text, not as links. Tested |
| New tabs | External links carry `rel="noopener noreferrer"` |
| Secrets | Nothing secret exists client-side. The built bundle is audited for connection strings, keys and internal identifiers |
| Retrieval internals | The client sends `q`, `limit` and the four metadata filters to `/search`, and nothing else. There is no method, model, profile or fusion parameter to send: filters describe the papers a reader wants, retrieval configuration describes how the ranker works, and only the first is a product feature. Tests assert both the exact parameter set and the absence of each named internal |
| Operational endpoints | `/health`, `/health/db` and `/metrics/*` are never called. The client has no code path that can reach them |
| Third parties | No analytics, no trackers, no third-party scripts, no external fonts. Everything loads from this origin |
| CSP | The API's `default-src 'none'` applies to API responses. The static frontend is served separately; a CSP for it belongs to whatever serves `dist/` |

### AI boundary

A search query is data. The frontend adds no prompt template, no system prompt,
no generative text, no agent, no tool execution and no model selection - there
is no LLM dependency anywhere in `web/`. The backend's `/search` runs an
embedding model with no instruction channel, and nothing here reinterprets user
text as instructions.

### Privacy

Search queries live in the URL and nowhere else. No search history is stored and
no query is sent to a third party. `localStorage` holds what a guest
made (section 3), which stays on the device until they have a confirmed account. The
backend logs query *length*, not query text.

---

## 9. Deployment

The build is static: `npm run build` produces `web/dist`.

| Requirement | Detail |
|---|---|
| Hosting | Any static host. The approved topology serves `dist/` from Caddy alongside the API |
| SPA fallback | **Required.** `/papers/:id`, `/profile` and `/search` are client routes with no file behind them, so unmatched paths must fall back to `index.html` or a deep link returns 404 |
| API base URL | Set `VITE_API_BASE_URL` at *build* time, or leave it unset when the proxy serves both from one origin |
| HTTPS | Terminated at the proxy. The frontend assumes it and asserts nothing about it |
| CORS | Set `ACADEMIOUS_CORS_ALLOWED_ORIGINS` to the real frontend origin. Never a wildcard |

Nothing about a specific host is hard-coded, and no infrastructure has been
changed by this milestone.

---

## 10. Known limitations

Each is tracked in [backlog.md](backlog.md), which carries the current status,
the reason it is deferred and what would trigger picking it up.

* **No SEO.** This is a client-rendered SPA, so paper pages are not indexable.
  The Phase 0 decision (section 11.7, option a) was to prerender later; the API
  already returns everything a full page render needs -
  [WEB-004](backlog.md#web-004).
* **Offset pagination only**, capped by the backend at 10,000 -
  [WEB-005](backlog.md#web-005).
* **No result-count control.** Search returns 20; the backend permits up to 50 -
  [WEB-006](backlog.md#web-006).
* **`axe` colour-contrast checks do not run under jsdom**, which has no
  canvas - [WEB-007](backlog.md#web-007).
