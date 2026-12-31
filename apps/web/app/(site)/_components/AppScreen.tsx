import type { ReactNode } from 'react';

/**
 * A screen of the app in a phone. The pictures are the App Store's own
 * captures (phase1626; owner, 2026-12-31: 「用那个截图里边的对 Buyer 的这一部分
 * 内容」): when the store's are taken again, these are too.
 */
export function AppScreen({
  name,
  alt,
  first = false,
  children,
}: {
  /** A file of `public/site/app`, without its ending. */
  name: string;
  alt: string;
  /** On the page's first screen, so not left until it is scrolled to. */
  first?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="screen">
      <div className="case">
        <div className="glass">
          <img
            className="cap"
            loading={first ? 'eager' : 'lazy'}
            src={`/site/app/${name}.jpg`}
            width={860}
            height={1868}
            alt={alt}
          />
          <i className="island" />
          {children}
        </div>
      </div>
    </div>
  );
}
