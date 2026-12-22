/**
 * Search, and browsing the newest papers when nothing has been typed.
 *
 * The query, the filters and the page number all live in the address and nowhere
 * else, so a result can be linked to and the back button works.
 *
 * Filters go to the server, which applies them before ranking. Filtering what is
 * on screen instead would cut a page of twenty to three. Results are shown in
 * the order they came back: the order is the answer.
 */

import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { MAX_QUERY_LENGTH, getAccountProfile, listPapers, saveAccountProfile, searchPapers } from "../api/client";
import { ApiError } from "../api/errors";
import type { PageInfo, PaperSummary } from "../api/types";
import { FilterPanel } from "../components/FilterPanel";
import { Icon } from "../components/Icon";
import { Pagination } from "../components/Pagination";
import { IntegrityLabel } from "../components/PaperRow";
import { ErrorMessage, Loading, Message } from "../components/States";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useRequest } from "../hooks/useRequest";
import { useLibrary } from "../library/context";
import { EMPTY_DRAFT, addTopic } from "../lib/draft";
import {
  NO_FILTERS,
  countActiveFilters,
  filtersToParams,
  filtersToSearchParams,
  parseFilters,
  type PaperFilters,
} from "../lib/filters";
import { firstSentence, authorLine, formatPublished, isFreeToRead, paperProvenance } from "../lib/format";
import { loadProfileDraft, saveProfileDraft } from "../lib/profileStorage";
import "./SearchPage.css";

const LIMIT = 20;

interface Results {
  papers: PaperSummary[];
  page: PageInfo | null;
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = (params.get("q") ?? "").trim();
  const tooLong = query.length > MAX_QUERY_LENGTH;
  const offset = query ? 0 : Math.max(0, Math.floor(Number(params.get("offset")) || 0));
  // Memoised on the text of the address: `useRequest` takes a new `run` for a
  // new request, and search allows twenty a minute.
  const address = params.toString();
  const filters = useMemo(() => parseFilters(new URLSearchParams(address)), [address]);
  const [open, setOpen] = useState(false);

  useDocumentTitle(query ? `${query}, search` : "Search");

  const run = useCallback(
    async (signal: AbortSignal): Promise<Results> => {
      if (query) {
        const found = await searchPapers({ q: query, limit: LIMIT, ...filtersToParams(filters) }, signal);
        return { papers: found.results.map((hit) => hit.paper), page: null };
      }
      const found = await listPapers({ limit: LIMIT, offset, ...filtersToParams(filters) }, signal);
      return { papers: found.results, page: found.page };
    },
    [query, offset, filters],
  );
  const { state, retry } = useRequest(run, !tooLong);

  const go = (nextQuery: string, nextFilters: PaperFilters, nextOffset = 0) => {
    const next = filtersToSearchParams(nextFilters);
    if (nextQuery) next.set("q", nextQuery);
    if (nextOffset > 0) next.set("offset", String(nextOffset));
    setParams(next);
  };

  const active = countActiveFilters(filters);
  const papers = state.data?.papers ?? [];

  return (
    <div className="page search">
      <header className="search__head">
        <h1>Search</h1>
        <SearchForm key={query} query={query} onSearch={(text) => go(text, filters)} />
      </header>
      <aside className={open ? "search__filters search__filters--open" : "search__filters"} id="filters" aria-label="Filters">
        <FilterPanel filters={filters} onChange={(next) => go(query, next)} />
      </aside>
      <section className="search__results" aria-label="Papers">
        <div className="search__bar">
          <p role="status" className="muted">
            {tooLong || state.status === "error" ? "" : state.status === "loading"
              ? (query ? "Searching…" : "Loading papers…")
              : query
                ? `${String(papers.length)} ${papers.length === 1 ? "paper" : "papers"}${papers.length > 0 ? ", best match first" : ""}`
                : `${(state.data.page?.total ?? 0).toLocaleString("en-GB")} papers, newest first`}
          </p>
          <button type="button" className="button button--second search__toggle" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
            <Icon name="tune" />{active > 0 ? `Filters (${String(active)})` : "Filters"}
          </button>
        </div>
        {tooLong ? (
          <Message title="That search is too long"><p>Keep it under {MAX_QUERY_LENGTH} characters.</p></Message>
        ) : state.status === "loading" ? (
          <Loading label="Loading results" count={4} />
        ) : state.status === "error" ? (
          <ErrorMessage error={state.error} onRetry={retry} />
        ) : papers.length === 0 ? (
          <Nothing query={query} filtered={active > 0} onClear={() => go(query, NO_FILTERS)} />
        ) : (
          <>
            <ol aria-label={query ? "Search results" : "Newest papers"}>
              {papers.map((paper) => <Result key={paper.id} paper={paper} />)}
            </ol>
            {query ? <Follow key={query} topic={query} /> : null}
            {state.data.page ? (
              <Pagination
                offset={state.data.page.offset}
                limit={state.data.page.limit}
                total={state.data.page.total}
                returned={state.data.page.returned}
                hasMore={state.data.page.has_more}
                onNavigate={(next) => { go("", filters, next); window.scrollTo(0, 0); }}
              />
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function SearchForm({ query, onSearch }: { query: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState(query);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(text.trim());
  };
  return (
    <form role="search" className="search__form" onSubmit={submit}>
      <input className="input" type="search" aria-label="Search papers" placeholder="A topic, a method or a title" value={text} maxLength={MAX_QUERY_LENGTH} autoComplete="off" onChange={(event) => setText(event.target.value)} />
      <button type="submit" className="button" aria-label="Search">
        <span className="search__word">Search</span>
        <Icon name="search" size={22} />
      </button>
    </form>
  );
}

function Result({ paper }: { paper: PaperSummary }) {
  const library = useLibrary();
  const { pathname, search } = useLocation();
  const saved = library.isSaved(paper.id);
  const source = paperProvenance(paper);
  const kind = paper.is_preprint && source && source.label !== "Preprint" ? `${source.label} preprint` : source?.label;
  const facts = [
    kind,
    paper.is_peer_reviewed ? "peer reviewed" : null,
    isFreeToRead(paper) ? "free to read" : null,
    formatPublished(paper),
  ].filter(Boolean).join(", ");
  const sentence = firstSentence(paper.abstract_preview);
  return (
    <li className="result">
      <IntegrityLabel status={paper.retraction_status} />
      <h2><Link to={`/papers/${paper.id}`} state={{ from: { to: pathname + search, label: search.includes("q=") ? "Back to search results" : "Back to papers" } }}>{paper.title}</Link></h2>
      {sentence ? <p className="result__sentence">{sentence}</p> : null}
      <p className="result__meta">
        {authorLine(paper.authors)}. {facts}
      </p>
      <button type="button" className="text-button text-button--plain result__save" aria-pressed={saved} onClick={() => library.toggleSaved(paper)}>
        <Icon name="saved" filled={saved} />{saved ? "Saved" : "Save"}
        <span className="sr-only">: {paper.title}</span>
      </button>
    </li>
  );
}

function Nothing({ query, filtered, onClear }: { query: string; filtered: boolean; onClear: () => void }) {
  if (filtered) {
    return (
      <Message title="No papers match these filters" action={<button type="button" className="button button--second" onClick={onClear}>Clear filters</button>}>
        <p>{query ? `There may be papers for “${query}”, but none that fit every filter you’ve set.` : "Nothing fits every filter you’ve set."}</p>
      </Message>
    );
  }
  if (!query) return <Message title="No papers yet"><p>New ones appear here as they come out.</p></Message>;
  return (
    <Message title="No papers found">
      <p>We hold recent work from five open sources, not everything ever published, so a paper you expect may not be here.</p>
      <p>Try broader words, or describe the topic instead of an exact title.</p>
    </Message>
  );
}

/** Turns a search into something that keeps finding papers by itself. */
function Follow({ topic }: { topic: string }) {
  const library = useLibrary();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [problem, setProblem] = useState<string | null>(null);

  const follow = async () => {
    const local = library.account ? null : loadProfileDraft();
    if (!library.account && !local) {
      void navigate(`/welcome?topic=${encodeURIComponent(topic)}`);
      return;
    }
    setState("busy");
    setProblem(null);
    try {
      const draft = local ?? (await getAccountProfile().catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 404) return EMPTY_DRAFT;
        throw cause;
      }));
      const edit = addTopic(draft, topic);
      if (edit.problem) {
        setProblem(edit.problem);
        setState("idle");
        return;
      }
      if (local) saveProfileDraft(edit.draft);
      else await saveAccountProfile(edit.draft);
      setState("done");
    } catch {
      setProblem("We couldn’t add that. Try again.");
      setState("idle");
    }
  };

  return (
    <div className="follow">
      <p className="muted" role="status">
        {state === "done" ? <>Added. <Link to="/interests">See your interests</Link></> : (problem ?? "Want papers like these without searching?")}
      </p>
      <button type="button" className="button button--second" disabled={state !== "idle"} onClick={() => void follow()}>
        {state === "done" ? "Added to your interests" : "Follow this topic"}
      </button>
    </div>
  );
}
