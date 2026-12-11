import { Children, type ReactNode, cloneElement, isValidElement } from 'react';

/**
 * The site's text pages — the legal pages (privacy, terms, fair housing,
 * credits) and Contact. The site's bar and footer come from the layout.
 *
 * As wide as every other page (phase934; owner: 「landing page里的其他文字子页面也
 * follow这个格式」, after About's 「文字不要只在左边」): the title across the
 * `wrap`, then the page's sections listed on the left — read off its own
 * `<h2>`s, each given an id to jump to — and the text on the right at reading
 * width.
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
  const sections: { id: string; label: string }[] = [];
  const body = Children.map(children, (child) => {
    if (!isValidElement<{ id?: string; children?: ReactNode }>(child) || child.type !== 'h2') {
      return child;
    }
    const label = textOf(child.props.children);
    const id = slug(label);
    sections.push({ id, label });
    return cloneElement(child, { id });
  });

  return (
    <div className="wrap legal">
      <header className="legal-head">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="pro">{title}</h1>
        {updated ? <p className="updated">Last updated {updated}</p> : null}
      </header>
      <div className="legal-grid">
        {sections.length > 1 ? (
          <nav className="legal-toc" aria-label="On this page">
            <p>On this page</p>
            <ol>
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.label}</a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <div className="prose">{body}</div>
      </div>
    </div>
  );
}

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return '';
}

/** "1. Information we collect" → "information-we-collect". */
function slug(label: string): string {
  return label
    .toLowerCase()
    .replace(/^\d+\.\s*/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
