/**
 * One paper in full, for reading and not for looking things up.
 *
 * The abstract is the page. Identifiers, licence and counts are filed to the
 * side, and a retraction comes before the title.
 */

import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getPaper, getPaperState } from "../api/client";
import type { PaperDetail, Vote } from "../api/types";
import { ExternalLink } from "../components/ExternalLink";
import { Icon } from "../components/Icon";
import { IntegrityNotice } from "../components/IntegrityNotice";
import { ErrorMessage, Loading } from "../components/States";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useRequest } from "../hooks/useRequest";
import { useLibrary } from "../library/context";
import { abstractParagraphs, authorLine, formatPublished, paperProvenance, stageText, topicLabels } from "../lib/format";
import { doiUrl, safeExternalUrl } from "../lib/url";
import "./PaperPage.css";

export function PaperPage() {
  const { paperId: id = "" } = useParams();
  const { state, retry } = useRequest(useCallback((signal: AbortSignal) => getPaper(id, signal), [id]), id !== "");
  useDocumentTitle(state.status === "success" ? state.data.title : null);

  if (state.status === "loading") return <div className="page"><Loading label="Loading paper" count={1} /></div>;
  if (state.status === "error") return <div className="page"><ErrorMessage error={state.error} onRetry={retry} what="paper" /></div>;
  return <Paper paper={state.data} />;
}

function Paper({ paper }: { paper: PaperDetail }) {
  const library = useLibrary();
  const from = (useLocation().state as { from?: { to: string; label: string } } | null)?.from;
  const saved = library.isSaved(paper.id);
  const pdf = safeExternalUrl(paper.open_access?.pdf_url);
  const page = safeExternalUrl(paper.open_access?.url);

  return (
    <div className="page paper">
      <article className="paper__article">
        <Link className="text-link" to={from?.to ?? "/search"}>{from?.label ?? "Search papers"}</Link>
        <IntegrityNotice status={paper.retraction_status} noticeUrl={paper.retraction_notice_url} />
        <h1>{paper.title}</h1>
        <p className="paper__authors">{authorLine(paper.authors, 12)}</p>
        <div className="paper__buttons">
          {pdf ? <ExternalLink className="button" href={pdf}>Read the PDF</ExternalLink>
            : page ? <ExternalLink className="button" href={page}>Read it at the source</ExternalLink> : null}
          <button type="button" className="button button--second" aria-pressed={saved} onClick={() => library.toggleSaved(paper)}>
            <Icon name="saved" filled={saved} />{saved ? "Saved" : "Save"}
          </button>
        </div>
        {paper.abstract ? (
          <section aria-labelledby="abstract">
            <h2 id="abstract">Abstract</h2>
            <div className="abstract">{abstractParagraphs(paper.abstract).map((text) => <p key={text}>{text}</p>)}</div>
          </section>
        ) : null}
        <Answer paperId={paper.id} />
      </article>
      <Facts paper={paper} source={pdf ? page : null} />
    </div>
  );
}

/** Teaches the next mix from a paper found any other way. */
function Answer({ paperId }: { paperId: string }) {
  const library = useLibrary();
  const { account, ready } = library;
  const [known, setKnown] = useState<Vote | null>(null);
  useEffect(() => {
    if (!ready || !account) return;
    const controller = new AbortController();
    getPaperState(paperId, controller.signal).then((state) => setKnown(state.vote), () => undefined);
    return () => controller.abort();
  }, [account, ready, paperId]);

  const vote = library.voteOn(paperId, account ? known : null);
  const answer = (value: Vote) => library.vote(paperId, vote === value ? null : value);
  return (
    <section className="paper__answer">
      <h2>Is this the kind of paper you want?</h2>
      <div className="paper__buttons">
        <button type="button" className="button button--second" aria-pressed={vote === "more"} onClick={() => answer("more")}><Icon name="more" />More like this</button>
        <button type="button" className="button button--second" aria-pressed={vote === "less"} onClick={() => answer("less")}><Icon name="less" />Less like this</button>
      </div>
      <p role="status" className="muted">
        {vote === "more" ? "Your next mix will lean this way." : vote === "less" ? "Your next mix will have less of this." : "Your answer shapes your next mix."}
      </p>
    </section>
  );
}

const LICENCES: Record<string, string> = {
  "cc-by": "You can share and reuse it, with credit",
  "cc-by-sa": "You can share and reuse it, with credit and the same licence",
  "cc-by-nc": "You can share it, but not commercially",
  "cc-by-nc-sa": "You can share it, but not commercially",
  "cc-by-nd": "You can share it, but not change it",
  "cc-by-nc-nd": "You can share it, but not change it or use it commercially",
  cc0: "Free to use in any way",
};

function Facts({ paper, source }: { paper: PaperDetail; source: string | null }) {
  const published = formatPublished(paper);
  const where = paperProvenance(paper)?.label;
  const topics = topicLabels(paper.topics, 5);
  const doi = doiUrl(paper.doi);
  const licence = paper.open_access?.licence;
  const others = Object.entries(paper.identifiers).filter(([type]) => type !== "doi");
  const rows: [string, React.ReactNode][] = [];
  if (published) rows.push(["Published", where ? `${published} on ${where}` : published]);
  else if (where) rows.push(["Published on", where]);
  const stage = stageText(paper);
  if (stage) rows.push(["Stage", stage]);
  if (paper.open_access?.is_open) {
    const terms = licence ? (LICENCES[licence.toLowerCase()] ?? `Licence: ${licence}`) : null;
    rows.push(["Reading it", terms ? `Free. ${terms}` : "Free"]);
  }
  if (topics.length > 0) rows.push([topics.length === 1 ? "Topic" : "Topics", topics.join(", ")]);
  if (paper.citation_count) rows.push(["Cited", `${paper.citation_count.toLocaleString("en-GB")} ${paper.citation_count === 1 ? "time" : "times"}`]);
  if (paper.doi) rows.push(["DOI", doi ? <ExternalLink href={doi}>{paper.doi}</ExternalLink> : paper.doi]);
  for (const [type, value] of others) rows.push([IDENTIFIERS[type] ?? type, value]);
  if (source) rows.push(["Source", <ExternalLink key="source" href={source}>View the original page</ExternalLink>]);

  return (
    <aside className="paper__facts" aria-label="About this paper">
      <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </aside>
  );
}

const IDENTIFIERS: Record<string, string> = { arxiv: "arXiv", pmid: "PubMed", pmcid: "PubMed Central", openalex: "OpenAlex" };
