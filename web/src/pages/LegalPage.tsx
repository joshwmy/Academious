/**
 * Shared frame for the privacy policy and the terms.
 *
 * Both live inside the application shell so a reader reaches them from any
 * page, signed in or not, and both read as plain prose, with a list of sections
 * beside them that can be linked to directly.
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "../lib/legal";
import "./LegalPage.css";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

interface LegalDocumentProps {
  title: string;
  lead: ReactNode;
  sections: LegalSection[];
  sibling: { to: string; label: string };
}

export function LegalDocument({ title, lead, sections, sibling }: LegalDocumentProps) {
  return (
    <div className="page legal">
      <nav className="legal__contents" aria-label="On this page">
        <ol>
          {sections.map((section) => (
            <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>
          ))}
        </ol>
      </nav>
      <article className="legal__text">
        <header className="page__head">
          <h1>{title}</h1>
          <p className="muted">Last updated {LEGAL_UPDATED}</p>
          <p className="lead">{lead}</p>
        </header>
        {sections.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
            <h2 id={`${section.id}-title`}>{section.title}</h2>
            {section.body}
          </section>
        ))}
        <footer>
          <p>
            Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. See also
            the <Link to={sibling.to}>{sibling.label}</Link>.
          </p>
        </footer>
      </article>
    </div>
  );
}
