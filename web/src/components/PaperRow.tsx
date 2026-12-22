/**
 * One paper in a list, with its tile, why it is there, and what to do about it.
 *
 * The title is the link and nothing else is wrapped in it, so its accessible
 * name is exactly the title and the buttons beside it stay buttons.
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { MixPaper, PaperSummary } from "../api/types";
import { useLibrary } from "../library/context";
import { becauseLabel, firstSentence, integrityNotice, sourceLine } from "../lib/format";
import { Icon } from "./Icon";
import { Tile } from "./Tiles";
import "./PaperRow.css";

export function IntegrityLabel({ status }: { status: string }) {
  const notice = integrityNotice(status);
  return notice ? <p className={`integrity-label integrity-label--${notice.level}`}>{notice.label}</p> : null;
}

/** Save, more, less. The names carry the title, or a list of them is a riddle. */
export function PaperActions({ item, mixId }: { item: MixPaper; mixId?: string | null }) {
  const library = useLibrary();
  const { paper } = item;
  const saved = library.isSaved(paper.id);
  const vote = library.voteOn(paper.id, item.vote);
  const answer = (value: "more" | "less") =>
    library.vote(paper.id, vote === value ? null : value, mixId);
  return (
    <div className="paper-actions" role="group" aria-label={`Actions for ${paper.title}`}>
      <button type="button" className="icon-button" aria-label="Save" title={saved ? "Remove from saved" : "Save"} aria-pressed={saved} onClick={() => library.toggleSaved(paper, mixId)}>
        <Icon name="saved" filled={saved} />
      </button>
      <button type="button" className="icon-button" aria-label="More like this" title="More like this" aria-pressed={vote === "more"} onClick={() => answer("more")}>
        <Icon name="more" />
      </button>
      <button type="button" className="icon-button" aria-label="Less like this" title="Less like this" aria-pressed={vote === "less"} onClick={() => answer("less")}>
        <Icon name="less" />
      </button>
    </div>
  );
}

export function PaperRow({
  paper,
  tile,
  to,
  from,
  big = false,
  note,
  actions,
}: {
  paper: PaperSummary;
  tile: number;
  to: string;
  /** Where a paper's own page should offer to go back to. */
  from?: { to: string; label: string };
  /** Room for a sentence of the abstract, when there are only a few papers. */
  big?: boolean;
  /** Said before the source and date. */
  note?: string;
  actions?: ReactNode;
}) {
  const sentence = big ? firstSentence(paper.abstract_preview) : null;
  return (
    <li className={big ? "paper-row paper-row--big" : "paper-row"}>
      <Tile index={tile} className="turns" />
      <div className="paper-row__text">
        <IntegrityLabel status={paper.retraction_status} />
        <h3 className="paper-row__title">
          <Link to={to} {...(from ? { state: { from } } : {})}>{paper.title}</Link>
        </h3>
        {sentence ? <p className="paper-row__sentence">{sentence}</p> : null}
        <p className="paper-row__meta">{[note, sourceLine(paper)].filter(Boolean).join(". ")}</p>
      </div>
      {actions ? <div className="paper-row__actions">{actions}</div> : null}
    </li>
  );
}

/** A paper that came with a reason: in a mix, or on its way to one. */
export function MixRow({
  item,
  tile,
  to,
  from,
  big,
  mixId,
}: {
  item: MixPaper;
  tile: number;
  to: string;
  from?: { to: string; label: string };
  big?: boolean;
  mixId?: string | null;
}) {
  return (
    <PaperRow
      paper={item.paper}
      tile={tile}
      to={to}
      note={becauseLabel(item)}
      actions={<PaperActions item={item} mixId={mixId ?? null} />}
      {...(from ? { from } : {})}
      {...(big ? { big } : {})}
    />
  );
}
