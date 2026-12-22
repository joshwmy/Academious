/**
 * Reading a mix, one paper at a time, to an end.
 *
 * Outside the usual frame: no menu, no list down the side. The tiles along the
 * top are the papers, so how much is left is always in view, and after the last
 * one there is a page that says you are done.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { getPaper, sendInteractions } from "../api/client";
import type { MixPaper, PaperDetail } from "../api/types";
import { ExternalLink } from "../components/ExternalLink";
import { Icon } from "../components/Icon";
import { IntegrityNotice } from "../components/IntegrityNotice";
import { ErrorMessage, Loading } from "../components/States";
import { Cover, Tile } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useMix, type LoadedMix } from "../hooks/useMix";
import { useRequest } from "../hooks/useRequest";
import { useLibrary } from "../library/context";
import {
  abstractParagraphs,
  authorLine,
  becauseText,
  capitalise,
  countPapers,
  formatPublished,
  paperProvenance,
  sourceLine,
  stageText,
  topicLabels,
} from "../lib/format";
import { tilesFor } from "../lib/tiles";
import { safeExternalUrl } from "../lib/url";
import "./ReadPage.css";

export function ReadPage() {
  const { mixId } = useParams();
  const state = useMix(mixId);
  if (state.status === "loading") return <main className="page"><Loading label="Opening your mix" count={1} /></main>;
  if (state.status === "error") return <main className="page"><ErrorMessage error={state.error} onRetry={state.retry} /></main>;
  if (state.status === "no-interests" || !state.mix || state.mix.papers.length === 0) return <Navigate to="/mix" replace />;
  return <Reader mix={state.mix} />;
}

function Reader({ mix }: { mix: LoadedMix }) {
  const [params, setParams] = useSearchParams();
  const { markRead } = useLibrary();
  const count = mix.papers.length;
  const tiles = tilesFor(mix.papers.map((item) => item.paper.id));
  const back = mix.id === null ? "/mix" : `/mixes/${mix.id}`;

  // The place is in the address, so a reload or a link comes back to it.
  // Without one, start at the first paper that has not been read.
  const [start] = useState(() => Math.max(0, mix.papers.findIndex((item) => !item.read)));
  const asked = params.get("paper");
  const place = asked === "end" ? count : asked === null ? start : clamp(Number(asked) - 1, count);
  const [forward, setForward] = useState(true);
  const item = mix.papers[place];

  const go = (next: number) => {
    setForward(next >= place);
    // Replacing, not adding: Back leaves the mix in one step.
    setParams({ paper: next >= count ? "end" : String(next + 1) }, { replace: true });
  };

  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(place);
  useEffect(() => {
    if (shown.current === place) return;
    shown.current = place;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [place]);

  useDocumentTitle(item ? item.paper.title : "That’s the whole mix");
  const slide = forward ? "slide-forward" : "slide-back";

  return (
    <div className="reader">
      <header className="reader__top">
        <Link className="text-link" to={back}>
          <span className="reader__back-long">Back to your mix</span>
          <span className="reader__back-short" aria-hidden="true">Mix</span>
        </Link>
        <nav className="reader__tiles" aria-label="Papers in this mix">
          {mix.papers.map((paper, n) => (
            <button key={paper.paper.id} type="button" aria-label={`Paper ${String(n + 1)} of ${String(count)}`} aria-current={n === place ? "step" : undefined} onClick={() => go(n)}>
              <Tile index={tiles[n] ?? 0} className={n <= place || paper.read ? "" : "tile--ahead"} />
            </button>
          ))}
        </nav>
        <p className="reader__count">{item ? `${String(place + 1)} of ${String(count)}` : count === 1 ? "Read" : `All ${String(count)} read`}</p>
      </header>
      {item ? (
        <Paper
          key={item.paper.id}
          item={item}
          mixId={mix.id}
          tile={tiles[place] ?? 0}
          nextId={mix.papers[place + 1]?.paper.id}
          heading={heading}
          slide={slide}
          last={place === count - 1}
          onNext={() => {
            markRead(item.paper.id, mix.id);
            go(place + 1);
          }}
        />
      ) : (
        <End mix={mix} tiles={tiles} heading={heading} back={back} onAgain={() => go(0)} slide={slide} />
      )}
    </div>
  );
}

function clamp(value: number, count: number): number {
  return Number.isInteger(value) ? Math.min(Math.max(value, 0), count - 1) : 0;
}

interface PaperProps {
  item: MixPaper;
  mixId: string | null;
  tile: number;
  nextId: string | undefined;
  heading: React.RefObject<HTMLHeadingElement | null>;
  slide: string;
  last: boolean;
  onNext: () => void;
}

function Paper({ item, mixId, tile, nextId, heading, slide, last, onNext }: PaperProps) {
  const { account } = useLibrary();
  const id = item.paper.id;
  const { state, retry } = useRequest(useCallback((signal: AbortSignal) => readPaper(id, signal), [id]));
  const loaded = state.status === "success";

  // The next one is fetched while this one is read, so turning over is instant.
  useEffect(() => {
    if (loaded && nextId) void readPaper(nextId).catch(() => undefined);
  }, [loaded, nextId]);

  const detail = state.data;
  const paper = detail ?? item.paper;
  const published = formatPublished(paper);
  const source = paperProvenance(paper)?.label;
  const topics = topicLabels(paper.topics, 2);
  const pdf = safeExternalUrl(detail?.open_access?.pdf_url);
  const page = safeExternalUrl(detail?.open_access?.url);
  const opened = () => {
    if (!account) return;
    void sendInteractions([{
      event_id: crypto.randomUUID(),
      type: "outbound_click",
      paper_id: id,
      occurred_at: new Date().toISOString(),
      ...(mixId ? { session_id: mixId.replaceAll("-", "") } : {}),
    }]).catch(() => undefined);
  };

  return (
    <>
      <main className="reader__paper">
        <aside className="reader__about" aria-label="About this paper">
          <Tile index={tile} className="turn-in" />
          <dl>
            <div><dt>Authors</dt><dd>{authorLine(paper.authors)}</dd></div>
            {published ? <div><dt>Published</dt><dd>{source ? `${published} on ${source}` : published}</dd></div> : null}
            {stageText(paper) ? <div><dt>Stage</dt><dd>{stageText(paper)}</dd></div> : null}
            {topics.length > 0 ? <div><dt>{topics.length === 1 ? "Topic" : "Topics"}</dt><dd>{topics.join(", ")}</dd></div> : null}
          </dl>
        </aside>
        <article className={`reader__article ${slide}`}>
          <p className="reader__because">{becauseText(item)}</p>
          <h1 ref={heading} tabIndex={-1}>{paper.title}</h1>
          <IntegrityNotice status={paper.retraction_status} noticeUrl={detail?.retraction_notice_url ?? null} />
          {state.status === "error" ? (
            <ErrorMessage error={state.error} onRetry={retry} what="paper" />
          ) : (
            <div className="abstract" aria-busy={!loaded}>
              {abstractParagraphs(detail?.abstract ?? item.paper.abstract_preview ?? "").map((text) => <p key={text}>{text}</p>)}
            </div>
          )}
          {pdf ? <ExternalLink className="text-link" href={pdf} onClick={opened}>Read the full paper (PDF)</ExternalLink>
            : page ? <ExternalLink className="text-link" href={page} onClick={opened}>Read it at the source</ExternalLink> : null}
        </article>
      </main>
      <ReaderBar item={item} mixId={mixId} last={last} onNext={onNext} />
    </>
  );
}

/**
 * Papers already fetched while reading, so going back to one is instant too.
 * Lives as long as the tab; a paper's abstract does not change under a reader.
 */
const fetched = new Map<string, PaperDetail>();

async function readPaper(id: string, signal?: AbortSignal): Promise<PaperDetail> {
  const known = fetched.get(id);
  if (known) return known;
  const paper = await getPaper(id, signal);
  fetched.set(id, paper);
  return paper;
}

function ReaderBar({ item, mixId, last, onNext }: { item: MixPaper; mixId: string | null; last: boolean; onNext: () => void }) {
  const library = useLibrary();
  const [note, setNote] = useState("");
  const { paper } = item;
  const saved = library.isSaved(paper.id);
  const vote = library.voteOn(paper.id, item.vote);
  const answer = (value: "more" | "less") => {
    const next = vote === value ? null : value;
    library.vote(paper.id, next, mixId);
    setNote(next === "more" ? "Your next mix will lean this way." : next === "less" ? "Your next mix will have less of this." : "");
  };
  return (
    <div className="reader__bar">
      <p role="status">{library.problem ?? note}</p>
      <div className="reader__buttons">
        <button type="button" className="button button--second" aria-pressed={saved} onClick={() => {
          library.toggleSaved(paper, mixId);
          setNote(saved ? "Removed from saved." : "Saved for later.");
        }}><Icon name="saved" filled={saved} /><span className="reader__word">{saved ? "Saved" : "Save"}</span></button>
        <button type="button" className="button button--second" aria-pressed={vote === "more"} onClick={() => answer("more")}><Icon name="more" /><span className="reader__word">More like this</span></button>
        <button type="button" className="button button--second" aria-pressed={vote === "less"} onClick={() => answer("less")}><Icon name="less" /><span className="reader__word">Less like this</span></button>
        <button type="button" className="button reader__next" onClick={onNext}>{last ? "Finish" : "Next paper"}</button>
      </div>
    </div>
  );
}

function End({ mix, tiles, heading, back, onAgain, slide }: { mix: LoadedMix; tiles: number[]; heading: React.RefObject<HTMLHeadingElement | null>; back: string; onAgain: () => void; slide: string }) {
  const library = useLibrary();
  const kept = mix.papers.filter((item) => library.isSaved(item.paper.id));
  const answered = mix.papers.some((item) => library.voteOn(item.paper.id, item.vote) !== null);
  const count = mix.papers.length;
  return (
    <main className={`reader__end ${slide}`}>
      <div className="reader__cover"><Cover tiles={tiles} /></div>
      <section>
        <h1 ref={heading} tabIndex={-1}>That’s the whole mix</h1>
        <p className="reader__sum">
          {answered ? "Your feedback will shape what comes next." : `${capitalise(countPapers(count))}, all seen.`}{" "}
          {library.account
            ? "The next mix comes when at least three new papers are worth your time."
            : "Create an account and the next one comes when at least three new papers are worth your time."}
        </p>
        {kept.length > 0 ? (
          <div>
            <h2>Saved from this mix</h2>
            <ul className="reader__kept">
              {kept.map(({ paper }) => (
                <li key={paper.id}>
                  <Link to={`/papers/${paper.id}`} state={{ from: { to: back, label: "Back to your mix" } }}>{paper.title}</Link>
                  <span className="muted">{sourceLine(paper)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="reader__after">
          {library.account ? <Link className="button" to={back}>Back to your mix</Link> : <Link className="button" to="/signup">Create account</Link>}
          <button type="button" className="text-button" onClick={onAgain}>Read it again</button>
        </div>
      </section>
    </main>
  );
}
