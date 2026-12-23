/**
 * The frame around every page but the landing page, setup and the reader.
 *
 * One menu, in one order. On a wide screen it runs along the top; on a phone the
 * same links sit at the bottom, under a thumb. They are one element in the
 * document, moved by CSS, so a screen reader meets them once.
 */

import { useEffect, useRef } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useLibrary } from "../library/context";
import { ExternalLink } from "./ExternalLink";
import { Icon, type IconName } from "./Icon";
import { LogoLink } from "./Logo";
import "./AppShell.css";

const LINKS: { label: string; to: string; icon: IconName; also?: RegExp }[] = [
  { label: "Mix", to: "/mix", icon: "mix", also: /^\/mixes/ },
  { label: "Search", to: "/search", icon: "search", also: /^\/papers\// },
  { label: "Saved", to: "/saved", icon: "saved" },
  { label: "Interests", to: "/interests", icon: "tune" },
];

function MainNav() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const links = [
    ...LINKS,
    user
      ? { label: "Account", to: "/account", icon: "account" as const }
      : { label: "Sign in", to: "/signin", icon: "account" as const },
  ];
  return (
    <nav className="main-nav" aria-label="Main">
      {links.map((link) => {
        const here = pathname === link.to || ("also" in link && link.also?.test(pathname));
        return (
          <Link key={link.to} to={link.to} aria-current={here ? "page" : undefined}>
            <Icon name={link.icon} size={22} />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  const { problem } = useLibrary();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);

  // A new page starts at its top, and a keyboard or screen reader starts there
  // too instead of on a link that no longer exists.
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="shell__top">
        <LogoLink to="/mix" />
        <MainNav />
      </header>
      <main id="main" className="shell__main" ref={main} tabIndex={-1}>
        {problem ? <p className="shell__problem" role="alert">{problem}</p> : null}
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        A curated corpus of recent research from arXiv, bioRxiv/medRxiv, Europe PMC and OpenAlex, not
        everything ever published. Retraction status comes from
        the <ExternalLink href="https://gitlab.com/crossref/retraction-watch-data">Retraction Watch database</ExternalLink>,
        distributed by Crossref under <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">CC-BY 4.0</ExternalLink>.
      </p>
      <nav aria-label="Legal">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
