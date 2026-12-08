import type { ReactNode } from 'react';

/**
 * One column of text under a title — the legal pages (privacy, terms, fair
 * housing, credits) and Contact. The site's bar and footer come from the layout.
 */
export function LegalLayout({
  eyebrow,
  title,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="wrap prose legal">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      {updated ? <p className="updated">Last updated {updated}</p> : null}
      {children}
    </div>
  );
}
