/**
 * Says a paper has been retracted, questioned or corrected.
 *
 * The one place this site interrupts on purpose: a reader who takes in the title
 * and the abstract and leaves must not be able to miss it.
 */

import { integrityNotice } from "../lib/format";
import { ExternalLink } from "./ExternalLink";
import "./IntegrityNotice.css";

export function IntegrityNotice({ status, noticeUrl }: { status: string; noticeUrl: string | null }) {
  const notice = integrityNotice(status);
  if (!notice) return null;
  return (
    <section className={`integrity integrity--${notice.level}`} role={notice.level === "danger" ? "alert" : "note"}>
      <h2>{notice.title}</h2>
      <p>{notice.description}</p>
      {noticeUrl ? (
        <ExternalLink className="text-link" href={noticeUrl}>
          {status === "retracted" ? "Read the retraction notice" : "Read the notice"}
        </ExternalLink>
      ) : null}
    </section>
  );
}
