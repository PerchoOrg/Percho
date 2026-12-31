import Link from 'next/link';
import { AppLink } from './AppLink';

/** What an address with nothing at it says: a mistyped link, a list or a film taken down. */
export function MissingPage() {
  return (
    <section className="end">
      <div className="wrap">
        <h2>There is nothing at this address.</h2>
        <p className="sub center">
          The link may be mistyped, or what it showed has been taken down. If someone sent it to
          you, ask them for it again.
        </p>
        <AppLink source="page-404" className="btn">
          Get the iPhone app
        </AppLink>
        <p className="note">
          <Link href="/buyers#tours">Or watch tours on the web</Link>
        </p>
      </div>
    </section>
  );
}
