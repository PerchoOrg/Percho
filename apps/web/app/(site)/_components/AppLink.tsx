'use client';

import { type ReactNode, useEffect, useState } from 'react';

/** The app is on iPhone only; an Android phone is sent to the tours on this site instead. */
function useAndroid(): boolean {
  const [android, setAndroid] = useState(false);
  useEffect(() => setAndroid(/android/i.test(navigator.userAgent)), []);
  return android;
}

/**
 * A button to the app. It goes through `/app`, which counts the tap under
 * `source` (`landing-hero`, `landing-agents`, … — read on `/admin/usage`) and
 * sends the visitor on to the App Store.
 */
export function AppLink({
  source,
  className,
  children,
}: {
  source: string;
  className?: string;
  children: ReactNode;
}) {
  const android = useAndroid();
  return android ? (
    <a className={className} href="/#tours">
      Watch tours on the web
    </a>
  ) : (
    <a className={className} href={`/app?s=${source}`}>
      {children}
    </a>
  );
}

/** The small print under an app button. */
export function AppNote({ children = 'Free on the App Store.' }: { children?: ReactNode }) {
  const android = useAndroid();
  return <p className="note">{android ? 'The Percho app is on iPhone.' : children}</p>;
}
