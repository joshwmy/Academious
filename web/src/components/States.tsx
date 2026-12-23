/**
 * Loading, empty and error views.
 *
 * The error copy is specific to each failure. "Something went wrong" is true of
 * all of them and useful for none: someone going too fast needs to know to wait,
 * someone whose search found the service busy needs to know to try again, and
 * someone with a dead link needs to know the paper is gone, not the site.
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { ApiError } from "../api/errors";
import { WaitingTile } from "./Tiles";
import "./States.css";

/** Holds the layout while a list loads, and says what is being waited for. */
export function Loading({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <div>
      <p role="status" className="sr-only">{label}</p>
      {Array.from({ length: count }, (_, index) => (
        <div className="loading-row" key={index} aria-hidden="true">
          <WaitingTile />
          <div className="loading-row__lines"><span /><span /><span /></div>
        </div>
      ))}
    </div>
  );
}

export function Message({
  title,
  children,
  action,
  level = 2,
  role,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** 1 when the message is the whole page. */
  level?: 1 | 2;
  role?: "alert" | "status";
}) {
  const Heading = `h${level}` as "h1" | "h2";
  return (
    <section className="message" {...(role ? { role } : {})}>
      <Heading className="message__title">{title}</Heading>
      {children ? <div className="message__body">{children}</div> : null}
      {action ? <div className="message__action">{action}</div> : null}
    </section>
  );
}

interface Copy {
  title: string;
  body: string;
  /** Repeating a request the server refused only repeats the refusal. */
  retry: boolean;
}

function describe(error: ApiError, what: "paper" | "page"): Copy {
  switch (error.kind) {
    case "not_found":
      return what === "paper"
        ? { title: "We don’t have this paper", body: "It may have been removed, or the link may be wrong.", retry: false }
        : { title: "We can’t find that", body: "It may have been removed, or the link may be wrong.", retry: false };
    case "rate_limited":
      return {
        title: "You’re going a bit fast",
        body: error.retryAfterSeconds
          ? `Try again in about ${String(error.retryAfterSeconds)} seconds.`
          : "Wait a moment, then try again.",
        retry: true,
      };
    case "capacity":
      return {
        title: "Search is busy",
        body: "Lots of people are searching. Wait a few seconds and try again.",
        retry: true,
      };
    case "invalid_request":
      return { title: "That didn’t work", body: error.message, retry: false };
    case "network":
      return { title: "We can’t reach Academious", body: "Check your connection, then try again.", retry: true };
    default:
      return { title: "Something went wrong", body: "That’s on our side. Trying again may help.", retry: true };
  }
}

export function ErrorMessage({
  error,
  onRetry,
  what = "page",
}: {
  error: ApiError;
  onRetry?: () => void;
  what?: "paper" | "page";
}) {
  const copy = describe(error, what);
  return (
    <Message
      title={copy.title}
      role="alert"
      action={
        copy.retry && onRetry ? (
          <button type="button" className="button button--second" onClick={onRetry}>Try again</button>
        ) : (
          <Link className="button button--second" to="/search">Search papers</Link>
        )
      }
    >
      <p>{copy.body}</p>
    </Message>
  );
}
