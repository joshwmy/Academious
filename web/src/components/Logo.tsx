/**
 * The Academious mark and wordmark.
 *
 * Three lines narrowing from everything that is published to the few papers
 * worth reading, with a dot where the reader's attention lands. Drawn as
 * geometry, never as a glyph, so it looks the same everywhere.
 *
 * `public/logo-mark.svg` and `public/favicon.svg` carry the same geometry;
 * `scripts/build-icons.py` turns it into the PNG and ICO files. Change all three
 * together.
 */

import { Link } from "react-router-dom";
import "./Logo.css";

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="logo__mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" />
      <g stroke="#fff" strokeWidth="3" strokeLinecap="round">
        <path d="M9 10.5H23" />
        <path d="M9 16H19.5" />
        <path d="M9 21.5H15.5" />
      </g>
      <circle cx="22" cy="21.5" r="2" fill="#fff" />
    </svg>
  );
}

export function LogoLink({ to = "/", onDark = false }: { to?: string; onDark?: boolean }) {
  return (
    <Link className={onDark ? "logo logo--dark" : "logo"} to={to} aria-label="Academious, home">
      <LogoMark />
      academious
    </Link>
  );
}
