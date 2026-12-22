/**
 * The latest mix, or how far along the next one is.
 *
 * Papers do not come out on a timetable, so neither do mixes. A finished mix is
 * therefore replaced on this page by a plain account of what has been found
 * since, and what there is to read in the meantime.
 */

import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { requestVerification, setMixEmail } from "../api/client";
import type { NextMix } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { MixRow, PaperActions, PaperRow } from "../components/PaperRow";
import { ErrorMessage, Loading } from "../components/States";
import { Cover, NextMixSlots } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useMix, type LoadedMix } from "../hooks/useMix";
import { useLibrary } from "../library/context";
import { capitalise, countPapers, formatDay, inWords } from "../lib/format";
import { tileFor, tilesFor } from "../lib/tiles";
import "./MixPage.css";

const FROM = { to: "/mix", label: "Back to your mix" };
/** How many mixes' worth fits "big" rows before the list gets too long. */
const BIG_UP_TO = 4;
const DAY_MS = 86_400_000;

export function LatestMixPage() {
  useDocumentTitle("Your mix");
  const state = useMix();

  if (state.status === "loading") return <div className="page"><Loading label="Loading your mix" /></div>;
  if (state.status === "error") return <div className="page"><ErrorMessage error={state.error} onRetry={state.retry} /></div>;
  if (state.status === "no-interests") return <Navigate to="/welcome" replace />;

  const { mix, next } = state;
  const unread = mix !== null && mix.papers.some((item) => !item.read);
  // A guest has no next mix to wait for, so theirs stays up when it is read.
  if (mix && mix.papers.length > 0 && (unread || mix.id === null)) return <MixView mix={mix} latest />;
  return <QuietView mix={mix} next={next} />;
}

export function OldMixPage() {
  const { mixId = "" } = useParams();
  const state = useMix(mixId);
  useDocumentTitle(
    state.status === "ready" && state.mix ? `Mix from ${formatDay(state.mix.issuedAt)}` : "A mix",
  );
  if (state.status === "loading") return <div className="page"><Loading label="Loading this mix" /></div>;
  if (state.status === "error") return <div className="page"><ErrorMessage error={state.error} onRetry={state.retry} /></div>;
  if (state.status === "no-interests" || !state.mix) return <Navigate to="/mix" replace />;
  return <MixView mix={state.mix} />;
}

function readerPath(mix: LoadedMix, position?: number): string {
  const base = mix.id === null ? "/mix/read" : `/mixes/${mix.id}/read`;
  return position === undefined ? base : `${base}?paper=${String(position + 1)}`;
}

function MixView({ mix, latest = false }: { mix: LoadedMix; latest?: boolean }) {
  const { account } = useLibrary();
  const tiles = tilesFor(mix.papers.map((item) => item.paper.id));
  const count = mix.papers.length;
  const started = mix.papers.some((item) => item.read) && mix.papers.some((item) => !item.read);
  const title = !latest ? formatDay(mix.issuedAt) : mix.isFirst ? "Your first mix" : "Your latest mix";
  const lead = mix.isFirst
    ? `${capitalise(countPapers(count))} from the last 90 days.`
    : latest
      ? `${capitalise(countPapers(count, "new paper"))}, ready since ${formatDay(mix.issuedAt)}.`
      : `${capitalise(countPapers(count))}.`;

  return (
    <>
      {account ? null : <KeepThisMix />}
      <div className="mix with-cover">
        <header className="mix__side">
          <Cover tiles={tiles} />
          <div className="page__head">
            <h1>{title}</h1>
            <p className="muted">{lead}</p>
          </div>
          <Link className="button" to={readerPath(mix)}>{started ? "Continue reading" : "Start reading"}</Link>
        </header>
        <section className="mix__main" aria-labelledby="in-this-mix">
          <h2 id="in-this-mix" className="sr-only">Papers in this mix</h2>
          <ol className="cover-list">
            {mix.papers.map((item, n) => (
              <MixRow key={item.paper.id} item={item} tile={tiles[n] ?? 0} to={readerPath(mix, n)} mixId={mix.id} big={count <= BIG_UP_TO} />
            ))}
          </ol>
          <div className="mix__end">
            <p className="muted">
              {account
                ? "That’s the whole mix. The next one comes when at least three new papers are worth your time."
                : "That’s the whole mix."}
            </p>
            {/* A first mix has none before it. */}
            {account && !(latest && mix.isFirst) ? <Link to="/mixes">Previous mixes</Link> : null}
          </div>
        </section>
      </div>
    </>
  );
}

/** Why this mix is not safe yet, and the one thing that fixes it. */
function KeepThisMix() {
  const { user } = useAuth();
  const [sent, setSent] = useState<"yes" | "failed" | null>(null);
  return (
    <section className="keep-mix" aria-label="Keep this mix">
      {user ? (
        <>
          <p role="status">
            {sent === "yes"
              ? "Sent. Open the link in the email to finish."
              : sent === "failed"
                ? "We couldn’t send it just now. Try again in a moment."
                : "Open the link we emailed you to keep this mix and get the next one."}
          </p>
          <button type="button" className="button button--night" onClick={() => {
            requestVerification(user.email).then(() => setSent("yes"), () => setSent("failed"));
          }}>Send it again</button>
        </>
      ) : (
        <>
          <p>This mix is on this device only. Create an account to keep it and get the next one.</p>
          <Link className="button button--night" to="/signup">Create account</Link>
        </>
      )}
    </section>
  );
}

function QuietView({ mix, next }: { mix: LoadedMix | null; next: NextMix | null }) {
  const { account, saved } = useLibrary();
  const [showFound, setShowFound] = useState(false);
  const found = next?.found ?? [];
  const needed = next?.needed ?? 3;
  const missed = next?.missed ?? [];
  const waiting = saved.filter((item) => !item.read);
  const [now] = useState(() => Date.now());
  const last = mix && mix.papers.length > 0 ? mix.issuedAt : null;
  const day = last ? formatDay(last) : "";
  // "Since Saturday" is only clear while there has been one Saturday, and says
  // nothing at all on the Saturday itself.
  const age = last === null ? 0 : now - new Date(last).getTime();
  const since =
    last === null ? "yet"
      : age < DAY_MS ? "since your last mix"
        : `since ${age < 6 * DAY_MS ? (day.split(" ")[0] ?? day) : day}`;

  return (
    <div className="mix">
      <header className="mix__side">
        <NextMixSlots found={Math.min(found.length, needed)} needed={needed} />
        <div className="page__head">
          <h1>{last ? "Your next mix isn’t ready yet" : "Your first mix isn’t ready yet"}</h1>
          <p className="muted">
            {found.length > 0
              ? `We’ve found ${countPapers(found.length)} worth your time ${since}. `
              : `Nothing new has been worth your time ${since}. `}
            {last
              ? `At ${inWords(needed)}, you get a new mix.`
              : "We look several times a day."}
          </p>
        </div>
        <div className="quiet__actions">
          {account ? <EmailMe /> : null}
          {found.length > 0 ? (
            <button type="button" className="text-button text-button--plain" aria-expanded={showFound} onClick={() => setShowFound(!showFound)}>
              {found.length === 1 ? "See the one so far" : `See the ${inWords(found.length)} so far`}
            </button>
          ) : null}
        </div>
      </header>
      <div className="mix__main">
        {showFound ? (
          <PaperSection title="Found so far" detail={capitalise(countPapers(found.length))}>
            {found.map((item) => (
              <MixRow key={item.paper.id} item={item} tile={tileFor(item.paper.id)} to={`/papers/${item.paper.id}`} from={FROM} />
            ))}
          </PaperSection>
        ) : null}
        {waiting.length > 0 ? (
          <PaperSection title="Saved, not read yet" detail={waiting.length > 3 ? <Link to="/saved">See all {waiting.length}</Link> : `${String(waiting.length)} ${waiting.length === 1 ? "paper" : "papers"}`}>
            {waiting.slice(0, 3).map(({ paper }) => (
              <PaperRow
                key={paper.id}
                paper={paper}
                tile={tileFor(paper.id)}
                to={`/papers/${paper.id}`}
                from={FROM}
                actions={<PaperActions item={{ paper, because: null, is_outside: false, read: false, saved: true, vote: null }} />}
              />
            ))}
          </PaperSection>
        ) : null}
        {missed.length > 0 ? (
          <PaperSection title="Good ones you missed" detail="From the last 90 days">
            {missed.map((item) => (
              <MixRow key={item.paper.id} item={item} tile={tileFor(item.paper.id)} to={`/papers/${item.paper.id}`} from={FROM} />
            ))}
          </PaperSection>
        ) : null}
        <section className="mix__end">
          <p className="muted">Often quiet? A broader interest brings mixes sooner.</p>
          <div className="mix__links">
            <Link to="/interests">Edit interests</Link>
            {account && mix ? <Link to="/mixes">Previous mixes</Link> : <Link to="/search">Search papers</Link>}
          </div>
        </section>
      </div>
    </div>
  );
}

function PaperSection({ title, detail, children }: { title: string; detail: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mix__heading"><h2>{title}</h2><p className="muted">{detail}</p></div>
      <ol>{children}</ol>
    </section>
  );
}

function EmailMe() {
  const { user, refresh } = useAuth();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  if (user?.mix_email) return <p className="quiet__told" role="status">We’ll email you when it’s ready.</p>;
  return (
    <>
      <button type="button" className="button button--second" disabled={state === "busy"} onClick={() => {
        setState("busy");
        setMixEmail(true).then(refresh).then(() => setState("idle"), () => setState("failed"));
      }}>Email me when it’s ready</button>
      {state === "failed" ? <p className="problem" role="alert">We couldn’t change that. Try again.</p> : null}
    </>
  );
}
