import { useState } from "react";
import { Link } from "react-router-dom";
import type { SavedPaper } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PaperRow } from "../components/PaperRow";
import { Loading, Message } from "../components/States";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useLibrary } from "../library/context";
import { tileFor } from "../lib/tiles";
import "./SavedPage.css";

const FROM = { to: "/saved", label: "Back to saved" };

export function SavedPage() {
  useDocumentTitle("Saved");
  const library = useLibrary();
  const { user } = useAuth();
  const [tab, setTab] = useState<"unread" | "read">("unread");
  const [last, setLast] = useState<{ item: SavedPaper; what: string } | null>(null);

  const unread = library.saved.filter((item) => !item.read);
  const read = library.saved.filter((item) => item.read);
  const shown = tab === "unread" ? unread : read;
  const show = (next: "unread" | "read") => { setTab(next); setLast(null); };

  return (
    <div className="page page--narrow saved">
      <h1>Saved</h1>
      {!library.account && library.ready ? (
        <section className="yellow-note">
          <p>
            {user
              ? "These are saved on this device only. Confirm your email to keep them and see them anywhere."
              : "These are saved on this device only. Create an account to keep them and see them anywhere."}
          </p>
          <Link className="button button--night" to={user ? "/account" : "/signup"}>{user ? "Confirm your email" : "Create account"}</Link>
        </section>
      ) : null}
      {!library.ready ? <Loading label="Loading your saved papers" /> : library.failed ? (
        <Message title="We can’t load your saved papers" role="alert" action={<button type="button" className="button button--second" onClick={library.reload}>Try again</button>}>
          <p>They’re safe in your account. Check your connection, then try again.</p>
        </Message>
      ) : (
        <>
          <div className="chips" role="group" aria-label="Show">
            <button type="button" className="chip" aria-pressed={tab === "unread"} onClick={() => show("unread")}>Not read yet ({unread.length})</button>
            <button type="button" className="chip" aria-pressed={tab === "read"} onClick={() => show("read")}>Read ({read.length})</button>
          </div>
          <div>
            <p role="status" className="saved__status">
              {last ? <>{last.what}<button type="button" className="text-button" onClick={() => { library.putSaved(last.item); setLast(null); }}>Undo</button></> : null}
            </p>
            {shown.length === 0 ? (
              <Message title={tab === "unread" ? "Nothing waiting to be read" : "Nothing marked as read yet"} action={<Link className="text-link" to="/mix">Go to your mix</Link>}>
                <p>{tab === "unread" ? "Use the bookmark on any paper to keep it here." : "Mark a saved paper as read and it moves here."}</p>
              </Message>
            ) : (
              <ul aria-label={tab === "unread" ? "Not read yet" : "Read"}>
                {shown.map((item) => (
                  <PaperRow
                    key={item.paper.id}
                    paper={item.paper}
                    tile={tileFor(item.paper.id)}
                    to={`/papers/${item.paper.id}`}
                    from={FROM}
                    actions={
                      <div className="saved__actions">
                        <button type="button" className="text-button text-button--plain" onClick={() => {
                          library.putSaved({ ...item, read: !item.read });
                          setLast({ item, what: item.read ? "Moved to Not read yet." : "Moved to Read." });
                        }}>{item.read ? "Mark as unread" : "Mark as read"}<span className="sr-only">: {item.paper.title}</span></button>
                        <button type="button" className="text-button text-button--plain text-button--quiet" onClick={() => {
                          library.removeSaved(item.paper.id);
                          setLast({ item, what: "Removed." });
                        }}>Remove<span className="sr-only">: {item.paper.title}</span></button>
                      </div>
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
