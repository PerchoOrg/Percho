import type { Metadata } from 'next';
import { MissingPage } from './(site)/_components/MissingPage';
import SiteLayout from './(site)/layout';

export const metadata: Metadata = { title: 'Page not found' };

/** An address no page answers, and a shared film or a list that is not there: under the site's bar and foot. */
export default function NotFound() {
  return (
    <SiteLayout>
      <MissingPage />
    </SiteLayout>
  );
}
