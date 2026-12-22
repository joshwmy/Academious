import { useCallback } from "react";
import { Link } from "react-router-dom";
import { listMixes } from "../api/client";
import type { MixListItem } from "../api/types";
import { ErrorMessage, Loading, Message } from "../components/States";
import { Ribbon } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useRequest } from "../hooks/useRequest";
import { useLibrary } from "../library/context";
import { capitalise, countPapers, formatDay } from "../lib/format";
import { tilesFor } from "../lib/tiles";
import "./MixesPage.css";

function progress(mix: MixListItem, newest: boolean): string {
  if (mix.unread === 0) return "All read";
  if (mix.unread < mix.paper_ids.length) return `${String(mix.unread)} left to read`;
  return newest ? "Latest" : "Not read yet";
}

export function MixesPage() {
  useDocumentTitle("Previous mixes");
  const { account, ready } = useLibrary();
  const { state, retry } = useRequest(useCallback((signal: AbortSignal) => listMixes(signal), []), ready && account);

  if (ready && !account) {
    return (
      <div className="page page--narrow">
        <Message level={1} title="Mixes are kept in your account" action={<><Link className="button" to="/signup">Create account</Link><Link className="text-link" to="/signin">Sign in</Link></>}>
          <p>Without one, only your first mix is kept, on this device.</p>
        </Message>
      </div>
    );
  }
  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1>Previous mixes</h1>
        <p className="lead">Mixes come when there’s enough good research, so the gaps vary.</p>
      </header>
      {state.status === "loading" ? <Loading label="Loading your mixes" /> : null}
      {state.status === "error" ? <ErrorMessage error={state.error} onRetry={retry} /> : null}
      {state.status === "success" && state.data.length === 0 ? (
        <Message title="No mixes yet"><p>Your first one appears here once it’s ready.</p></Message>
      ) : null}
      {state.status === "success" ? (
        <ol>
          {state.data.map((mix, n) => (
            <li className="mix-item" key={mix.id}>
              <div className="mix-item__art"><Ribbon tiles={tilesFor(mix.paper_ids)} /></div>
              <div>
                <h2><Link to={`/mixes/${mix.id}`}>{formatDay(mix.issued_at)}</Link></h2>
                <p className="muted">{capitalise(countPapers(mix.paper_ids.length))}. {progress(mix, n === 0)}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
