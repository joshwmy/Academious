/**
 * The only way this application renders a link to somewhere it does not control.
 *
 * The URL is validated first (`safeExternalUrl`); an unsupported scheme renders
 * as plain text rather than as a link, so hostile metadata cannot become a
 * clickable `javascript:` payload. `rel="noopener noreferrer"` is not optional:
 * `noopener` denies the opened page a handle on this one, and `noreferrer`
 * keeps the reader's current paper out of a third party's logs.
 */

import { safeExternalUrl } from "../lib/url";

interface ExternalLinkProps {
  href: string | null | undefined;
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export function ExternalLink({
  href,
  children,
  className,
  onClick,
}: ExternalLinkProps) {
  const safe = safeExternalUrl(href);

  if (!safe) {
    return <span className={className}>{children}</span>;
  }

  return (
    <a
      {...(className ? { className } : {})}
      {...(onClick ? { onClick } : {})}
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
